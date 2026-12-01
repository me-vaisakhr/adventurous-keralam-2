import sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'source'))
from support_geometry import project_support_box
# Actual revision-10 Vault-folded frame 60 vertex inside the tabletop.
p=(.17725570499897003,.30570778250694275,.6136984825134277);center=(0,0,.618);half=(.55,.31,.022)
q=project_support_box(p,center,half)
assert any(abs(q[i]-center[i])>=half[i]for i in range(3)),'Cloth vertex remains inside tabletop'
assert math.dist(p,q)<.03,'Contact correction changes garment shape excessively'
for p in [(0,0,.8),(.8,0,.62),(0,-.5,.62),(0,0,.4)]:assert project_support_box(p,center,half)==p
print('PROP_PROJECTION_PASS')
