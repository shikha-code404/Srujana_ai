import logging


def setup_logging(env: str = "dev") -> None:
    logging.basicConfig(
        level=logging.DEBUG if env == "dev" else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    # One line per OCPP frame or job run would drown everything else.
    for noisy in ("ocpp", "websockets", "apscheduler", "httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
