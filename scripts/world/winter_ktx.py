"""Build GPU-native, sRGB BC1 winter mip chains with Pillow's DXT1 encoder."""
from io import BytesIO
from pathlib import Path
from struct import pack
from PIL import Image

root = Path(__file__).resolve().parents[2] / 'public/textures'
for name in ('kit_siding', 'snow', 'slush', 'kit_brick', 'wood_floor', 'kit_lumber', 'kit_tin', 'plastered_wall',
             'facade_wall', 'rusty_metal_02', 'red_laterite_soil_stones', 'gravelly_sand', 'sand_01'):
    source = Image.open(root / f'{name}_diff.jpg').convert('RGB').transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    levels = []
    width = size = 256 if name in ('gravelly_sand', 'red_laterite_soil_stones', 'sand_01', 'plastered_wall', 'rusty_metal_02') else 512
    while size:
        stream = BytesIO()
        source.resize((size, size), Image.Resampling.LANCZOS).save(stream, 'DDS', pixel_format='DXT1')
        assert stream.getvalue()[84:88] == b'DXT1'
        levels.append(stream.getvalue()[128:])
        size //= 2
    # Khronos basic DFD, BC1 RGB, BT.709, sRGB, 4x4 blocks with a single 64-bit sample.
    dfd = pack('<IIHH4B4B8B', 44, 0, 2, 40, 128, 1, 2, 0, 3, 3, 0, 0, 8, *([0]*7))
    dfd += pack('<HBB4BII', 0, 63, 0, 0, 0, 0, 0, 0, 0xffffffff)
    start = 80 + 24 * len(levels)
    data = bytearray(b'\xabKTX 20\xbb\r\n\x1a\n')
    data.extend(pack('<13I2Q', 132, 1, width, width, 0, 0, 1, len(levels), 0, start, len(dfd), 0, 0, 0, 0))
    offset = start + len(dfd) + 4
    for i, level in enumerate(levels):
        data.extend(pack('<QQQ', offset + sum(map(len, levels[i+1:])), len(level), len(level)))
    data.extend(dfd + bytes(4) + b''.join(reversed(levels)))
    (root / f'{name}_diff.ktx2').write_bytes(data)
