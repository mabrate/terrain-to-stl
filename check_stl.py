"""Check the binary mesh exported by the relief prototype."""
import collections
import math
import struct
import sys
from pathlib import Path

data = Path(sys.argv[1]).read_bytes()
count, = struct.unpack_from('<I', data, 80)
assert len(data) == 84 + count * 50
edges = collections.Counter()
points = set()
volume = 0
for face in struct.iter_unpack('<12f2x', data[84:]):
    normal, a, b, c = (face[i:i+3] for i in range(0, 12, 3))
    points.update([a, b, c])
    edges.update([(a, b), (b, c), (c, a)])
    x, y, z = (j-i for i, j in zip(a, b))
    u, v, w = (j-i for i, j in zip(a, c))
    cross = (y*w-z*v, z*u-x*w, x*v-y*u)
    assert math.dist(normal, [n/math.hypot(*cross) for n in cross]) < .001
    volume += sum(i*j for i, j in zip(a, cross))/6
assert volume > 0
assert all(n == 1 and edges[b, a] == 1 for (a, b), n in edges.items())
assert len(points) - len(edges)//2 + count == 2
print(count, 'triangles, closed and oriented, bounds in mm',
      [(min(axis), max(axis)) for axis in zip(*points)])
