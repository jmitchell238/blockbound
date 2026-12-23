# Writes art/redpanda.webp from redpanda.png (made by cut2.py): warms the puppet
# parts to the pose pictures' colour and fades the tops of the legs so no joint
# shows. Run from anywhere.
import json, os
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
J = json.load(open(os.path.join(here, 'redpanda.json')))['box']
A = np.array(Image.open(os.path.join(here, 'redpanda.png')).convert('RGBA')).astype(np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# Added to the russet pixels only: white, cream and dark fur stay as they are.
ADD = {'head': (1, 0, 13), 'headShut': (1, 0, 13), 'headOpen': (1, 0, 13),
       'body': (9, 6, 17), 'tail': (13, 9, 19), 'tailLevel': (13, 9, 19)}
for n, d in ADD.items():
    x, y, w, h = J[n]
    t = A[y:y + h, x:x + w]
    hsv = np.array(Image.fromarray(t[..., :3].astype(np.uint8)).convert('HSV')).astype(np.float32)
    hue, sat, val = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
    k = smooth(4, 12, hue) * (1 - smooth(34, 44, hue)) * smooth(.58, .74, sat) * smooth(.34, .55, val)
    t[..., :3] = np.clip(t[..., :3] + k[..., None] * np.array(d, np.float32), 0, 255)

for n, (a, b) in {'foreleg': (.04, .40), 'hindleg': (.06, .48), 'forelegBent': (.04, .40)}.items():
    x, y, w, h = J[n]
    A[y:y + h, x:x + w, 3] *= smooth(a, b, np.linspace(0, 1, h)[:, None])

A[A[..., 3] < 1] = 0
Image.fromarray(np.round(A).astype(np.uint8), 'RGBA').save(
    os.path.join(here, '..', '..', '..', 'art', 'redpanda.webp'),
    quality=90, method=6, exact=False, alpha_quality=90)
