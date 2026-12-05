"""Read entries of a large remote zip using HTTP range requests, without downloading all of it."""
import io, sys, urllib.request, zipfile

class RangeFile(io.RawIOBase):
    def __init__(self, url):
        self.url, self.pos = url, 0
        req = urllib.request.Request(url, method='HEAD')
        with urllib.request.urlopen(req, timeout=120) as r:
            self.url = r.geturl()  # follow the redirect to the storage URL once
            self.size = int(r.headers['Content-Length'])
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos
    def read(self, n=-1):
        if n is None or n < 0: n = self.size - self.pos
        if n == 0 or self.pos >= self.size: return b''
        end = min(self.size, self.pos + n) - 1
        for attempt in range(5):
            try:
                req = urllib.request.Request(self.url, headers={'Range': f'bytes={self.pos}-{end}'})
                with urllib.request.urlopen(req, timeout=300) as r:
                    data = r.read()
                break
            except Exception as e:
                if attempt == 4: raise
        self.pos += len(data)
        return data
    def readinto(self, b):
        d = self.read(len(b)); b[:len(d)] = d; return len(d)

def open_remote(url):
    return zipfile.ZipFile(io.BufferedReader(RangeFile(url), buffer_size=1 << 20))


def read_entry(zf, name):
    """Returns the uncompressed bytes of one entry, including Deflate64 (method 9), which the standard
    zipfile module cannot read. Deflate64 needs the `inflate64` package (pip install inflate64)."""
    info = zf.getinfo(name)
    if info.compress_type != 9:
        return zf.read(name)
    import struct, inflate64
    fp = zf.fp
    fp.seek(info.header_offset)
    header = fp.read(30)
    name_len, extra_len = struct.unpack('<HH', header[26:30])
    fp.seek(info.header_offset + 30 + name_len + extra_len)
    out, inflater, left = [], inflate64.Inflater(), info.compress_size
    while left > 0:
        chunk = fp.read(min(left, 8 << 20))
        left -= len(chunk)
        out.append(inflater.inflate(chunk))
    data = b''.join(out)
    assert len(data) == info.file_size, (len(data), info.file_size)
    return data

if __name__ == '__main__':
    z = open_remote(sys.argv[1])
    for i in z.infolist():
        if len(sys.argv) < 3 or sys.argv[2] in i.filename:
            print(i.filename, i.file_size, i.compress_size)
