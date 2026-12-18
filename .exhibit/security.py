import os
import secrets
os.environ.update(DATABASE_URL="postgresql+psycopg://localhost:1/unreachable_test",EXHIBITION_MODE="true",SCHEDULER_ENABLED="false",JWT_SECRET=secrets.token_hex(32),SIM_TOKEN=secrets.token_hex(32))
from app.main import app
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
client=TestClient(app)
for path in ["/stations","/operator/stations","/analytics/stations","/auth/me","/reservations/me","/auth/stream-ticket"]:
 r=client.get("/api/v1"+path)
 print(path,r.status_code)
 assert r.status_code==401
r=client.post("/api/v1/auth/register",json=dict(username="visiting",password="temporary-test-123",name="Visitor"))
print("register",r.status_code)
assert r.status_code==403
for path in ["/ws/live","/ocpp/L1"]:
 try:
  with client.websocket_connect(path): raise AssertionError()
 except WebSocketDisconnect as e:
  print(path,e.code)
  assert e.code==1008
