"""Continuous cross-section weights for a loose garment enclosing both legs."""

def rail_weight(x):
 # The reference wrap spans ~0.6 m. A narrow sigmoid moves a front support
 # center beyond its cloth point and reverses the outward direction.
 return max(0.,min(1.,.5+x/.60))

def project_support_box(point,center,half,padding=.004):
 local=[point[i]-center[i]for i in range(3)]
 if any(abs(local[i])>=half[i]+padding for i in range(3)):return tuple(point)
 axis=min(range(3),key=lambda i:half[i]+padding-abs(local[i]));local[axis]=(half[axis]+padding)*(1 if local[axis]>=0 else -1)
 return tuple(local[i]+center[i]for i in range(3))
