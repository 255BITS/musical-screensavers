# Cut single frames out of a plate scan, two to a sheet with a labeled grid, for marking by eye:
#   python -B training/gait/cut.py SCANS OUT 621 20 180 780 852   (the window shown, of a 780 wide frame)
# SCANS holds 014.jpg (plate 626), 062.jpg (631) and 040.jpg (621).
import subprocess, sys, json, os
# boxes are read off a 1400 px wide view of the central 76% x 66% of the 7682 px scan
PLATES = {
  # name: (file, rows [(y0, y1)], cols [x0 ...], frame width, order of frames as (row, col))
  '626': ('014', [(62,223),(240,395),(413,567),(585,738)], [263,478,699,922], 217, None),
  # moving left: numbered right to left, shown mirrored so that travel is to the right
  '631': ('062', [(161,314),(331,481)], [1113,912,710,508,306,108], 196, 'flop'),
  '621': ('040', [(194,394),(422,617)], [86,296,505,716,925,1133], 204, None),
}
def frames(p):
    f, rows, cols, w, _ = PLATES[p]
    return [(cols[c], rows[r][0], w, rows[r][1]-rows[r][0]) for r in range(len(rows)) for c in range(len(cols))]
def run(full, out, name, boxes, first, count, window):
    fw = int(subprocess.check_output(['magick', 'identify', '-format', '%w', full]))
    S, OX, OY = 5838/1400*fw/7682, 922*fw/7682, 1032*fw/7682   # smaller scans, same page
    wx0, wy0, wx1, wy1 = window          # part of the 780-wide frame that is shown
    k = 1100 / (wx1 - wx0)
    W, H = 1100, int(round((wy1 - wy0) * k))
    tiles = []
    for i in range(first, min(first+count, len(boxes))):
        x, y, w, h = boxes[i]
        u = w * S / 780                  # full-scan pixels per frame unit
        t = '%s/_t%d.png' % (out, i)
        cmd = ['magick', full, '-crop', '%dx%d+%d+%d' % ((wx1-wx0)*u, (wy1-wy0)*u, OX+x*S+wx0*u, OY+y*S+wy0*u), '+repage', '-resize', '%dx%d!' % (W, H), '-level', '0%,100%,1.35'] + (['-flop'] if PLATES[name][4] == 'flop' else [])
        cmd += ['-stroke', 'rgba(0,120,255,0.30)', '-strokewidth', '1']
        xs = range((wx0//50+1)*50, wx1, 50); ys = range((wy0//50+1)*50, wy1, 50)
        for gx in xs: cmd += ['-draw', 'line %d,0 %d,%d' % ((gx-wx0)*k, (gx-wx0)*k, H)]
        for gy in ys: cmd += ['-draw', 'line 0,%d %d,%d' % ((gy-wy0)*k, W, (gy-wy0)*k)]
        cmd += ['-stroke', 'none', '-fill', 'blue', '-pointsize', '17']
        for gx in xs: cmd += ['-draw', "text %d,16 '%d'" % ((gx-wx0)*k+2, gx)]
        for gy in ys: cmd += ['-draw', "text 3,%d '%d'" % ((gy-wy0)*k-3, gy)]
        cmd += ['-fill', 'red', '-pointsize', '30', '-draw', "text 40,50 '%s #%d'" % (name, i), '-bordercolor', 'black', '-border', '3', t]
        subprocess.run(cmd, check=True); tiles.append(t)
    subprocess.run(['magick', 'montage'] + tiles + ['-tile', '1x', '-geometry', '+0+0', '%s/%s_%02d.jpg' % (out, name, first)], check=True)
    for t in tiles: os.remove(t)
if __name__ == '__main__':
    d, out, name = sys.argv[1], sys.argv[2], sys.argv[3]
    window = tuple(map(int, sys.argv[4:8]))
    boxes = frames(name)
    for first in range(0, len(boxes), 2):
        run('%s/%s.jpg' % (d, PLATES[name][0]), out, name, boxes, first, 2, window)
    print(len(boxes))
