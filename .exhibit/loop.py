from zipfile import ZipFile, ZIP_DEFLATED
import re
from xml.etree import ElementTree as ET
P='{http://schemas.openxmlformats.org/presentationml/2006/main}'
with ZipFile('extended.pptx') as src, ZipFile('extended-loop.pptx','w',ZIP_DEFLATED) as out:
 for n in src.namelist():
  b=src.read(n)
  if re.fullmatch(r'ppt/slides/slide\d+.xml',n):
   t=b.decode()
   delay=10000 if n.endswith('/slide1.xml') else 25000 if n.endswith(("slide10.xml","slide11.xml")) else 15000
   trans=f'<p:transition advClick="0" advTm="{delay}" spd="fast"><p:fade/></p:transition>'
   t=re.sub(r'(<p:(?:timing|extLst)\b|</p:sld>)',lambda m: trans+m[0] if m.start()>t.index('</p:cSld>') else m[0],t) if False else t.replace('</p:sld>',trans+'</p:sld>')
   b=t.encode()
   assert len(ET.fromstring(b).findall(P+'transition'))==1
  if n=='ppt/presProps.xml':
   t=b.decode()
   t=re.sub(r'<p:showPr\b.*?(?:/>|</p:showPr>)','',t,flags=re.S)
   show='<p:showPr loop="1" useTimings="1"><p:kiosk/><p:sldAll/></p:showPr>'
   t=re.sub(r'(<p:(?:clrMru|extLst)\b|</p:presentationPr>)',lambda m:show+m[0],t,count=1)
   b=t.encode()
   assert ET.fromstring(b).find(P+'showPr') is not None
  out.writestr(n,b)
assert 'ppt/presProps.xml' in src.namelist()

