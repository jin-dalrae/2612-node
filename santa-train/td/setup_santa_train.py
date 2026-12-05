# Run inside TouchDesigner's Textport (builds the Santa Train network in /project1):
#   p = '/path/to/santa-train/td/setup_santa_train.py'; exec(open(p).read(), dict(globals(), __file__=p))
# Or set SANTA_TRAIN_TD_DIR below to the folder holding santa_train_td.frag.
import os

SANTA_TRAIN_TD_DIR = ''
ROOT = SANTA_TRAIN_TD_DIR or (os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else project.folder)
FRAG = os.path.join(ROOT, 'santa_train_td.frag')
if not os.path.isfile(FRAG):
    raise FileNotFoundError(FRAG + ' not found; set SANTA_TRAIN_TD_DIR or pass __file__ as shown above')
parent_comp = op('/project1')

def make(kind, name, x, y):
    o = parent_comp.op(name) or parent_comp.create(kind, name)
    o.nodeX, o.nodeY = x, y
    return o

controls = make(constantCHOP, 'controls', 0, 300)
for i, (n, v) in enumerate([('speed', 0.18), ('rain', 0.7), ('audio', 0.0), ('bright', 1.0)]):
    setattr(controls.par, 'const%dname' % i, n)
    setattr(controls.par, 'const%dvalue' % i, v)

speed_sel = make(selectCHOP, 'speed_sel', 150, 300)
speed_sel.inputConnectors[0].connect(controls)
speed_sel.par.channames = 'speed'
travel = make(speedCHOP, 'travel', 300, 300)
travel.inputConnectors[0].connect(speed_sel)

shader = make(textDAT, 'santa_train_frag', 0, 100)
shader.par.file = FRAG
shader.par.syncfile = True

def make_screen(name, mode, w, h, x):
    g = make(glslTOP, name, x, 100)
    g.par.pixeldat = shader
    g.par.outputresolution = 'custom'
    g.par.resolutionw, g.par.resolutionh = w, h
    g.par.format = 'rgba16float'
    uniforms = [('iTime', 'absTime.seconds'), ('uMode', str(mode)), ('uTravel', "op('travel')[0]"),
                ('uRain', "op('controls')['rain']"), ('uAudio', "op('controls')['audio']"),
                ('uBright', "op('controls')['bright']")]
    for i, (n, expr) in enumerate(uniforms):
        getattr(g.par, 'vec%dname' % i).val = n
        p = getattr(g.par, 'vec%dvaluex' % i)
        p.expr = expr
        p.mode = ParMode.EXPRESSION
    return g

# Full native sizes. Lower these (e.g. 0.55x: 2112x880 / 1056x1048) if the GPU can't hold 60 fps.
make_screen('ceiling', 1, 3840, 1600, 200)
make_screen('circle_left', 0, 1920, 1904, 400)
make_screen('circle_right', 0, 1920, 1904, 600)
print('Santa Train network ready: ceiling, circle_left, circle_right')
