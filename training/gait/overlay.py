# Draw the marked points back on the frames: overlay.py MARKS_DIR PLATES_DIR PLATE OUT.jpg
import subprocess, sys, os, importlib
sys.path.insert(0, sys.argv[1]); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut, muybridge
full, plate, out = sys.argv[2], sys.argv[3], sys.argv[4]
pts, ground = muybridge.points(plate)
boxes = cut.frames(plate)
fw = int(subprocess.check_output(['magick', 'identify', '-format', '%w', full]))
S, OX, OY = 5838/1400*fw/7682, 922*fw/7682, 1032*fw/7682
tiles = []
for i, (p, level) in enumerate(zip(pts, ground)):
    x, y, w, h = boxes[i]
    u = w * S / 780
    W, H = 640, int(640 * h * S / (w * S))
    k = W / 780
    flop = cut.PLATES[plate][4] == 'flop'
    t = out + '.%02d.png' % i
    cmd = ['magick', full, '-crop', '%dx%d+%d+%d' % (w*S, h*S, OX+x*S, OY+y*S), '+repage', '-resize', '%dx%d!' % (W, H), '-level', '0%,100%,1.5'] + (['-flop'] if flop else [])
    P = lambda a: '%.0f,%.0f' % (a[0]*k, a[1]*k)
    cmd += ['-fill', 'none', '-strokewidth', '2', '-stroke', 'yellow', '-draw', 'line %s %s' % (P(p[0]), P(p[1]))]
    cmd += ['-stroke', 'green', '-draw', 'line 0,%d %d,%d' % (level*k, W, level*k)]
    for leg, col in enumerate(('red', 'orange', 'blue', 'cyan')):
        a, b, c = p[2+3*leg], p[3+3*leg], p[4+3*leg]
        cmd += ['-stroke', col, '-draw', 'polyline %s %s %s' % (P(a), P(b), P(c))]
    cmd += ['-stroke', 'none', '-fill', 'red', '-pointsize', '28', '-draw', "text 10,30 '%d'" % i, t]
    subprocess.run(cmd, check=True); tiles.append(t)
subprocess.run(['magick', 'montage'] + tiles + ['-tile', '3x', '-geometry', '+2+2', out], check=True)
for t in tiles: os.remove(t)
