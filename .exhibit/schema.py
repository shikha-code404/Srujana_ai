import json,sys
a=json.load(open('lib/api/openapi.json',encoding='utf8'))
s=a['components']['schemas']
if len(sys.argv)<2:
 for k,v in a['paths'].items():
  for m,d in v.items():
   o=d['responses'].get('200',d['responses'].get('201',{})).get('content',{}).get('application/json',{}).get('schema',{})
   print(m,k[7:],o.get('items',o).get('$ref','').split('/')[-1])
for k,v in s.items():
 if any(i in k for i in sys.argv[1:]): print(k, ' '.join(v.get('properties',{})) or v.get('enum'))
