"""SAMPLE DATA ONLY.

Every station, operator, user, price and coordinate below is made up or approximate,
for the Pune pilot proof of concept. None of it describes real chargers or people.

Corridor stations and their chargers copy the "EVConnect PoC" page.
"""

from decimal import Decimal

DEMO_PASSWORD = "demo1234"

PRICE_PER_KWH = {"DC": Decimal("22.00"), "AC": Decimal("14.00")}

HIGHWAY_OPERATOR = "Sahyadri Highway Charging"
CITY_OPERATOR = "Pune City ChargeGrid"

OPERATORS = [
    (HIGHWAY_OPERATOR, "ops@sahyadri.demo"),
    (CITY_OPERATOR, "ops@citygrid.demo"),
]

# (name, email, role)
USERS = [
    ("Rahul", "rahul@demo", "driver"),
    ("Sneha", "sneha@demo", "driver"),
    ("Imran", "imran@demo", "driver"),
    ("Meera", "meera@demo", "operator"),
    ("Pune station operator", "pune-operator@demo", "operator"),
    ("Arjun", "arjun@demo", "planner"),
    ("Admin", "admin@demo", "admin"),
]

# Business affiliation is separate from station access.
OPERATOR_STATIONS = [("meera@demo", "Lonavala"), ("pune-operator@demo", "Pune")]
OPERATOR_USERS = [(HIGHWAY_OPERATOR, "meera@demo")]

DC60 = ("DC", 60, "CCS2")
DC30 = ("DC", 30, "CCS2")
AC22 = ("AC", 22, "Type 2")
LECCS = ("DC", 3, "LECCS")


def _chargers(prefix: str, *specs: tuple) -> list[tuple]:
    return [(f"{prefix}{i}", *spec) for i, spec in enumerate(specs, start=1)]


def _corridor(key, name, short, address, lat, lng, km, amenities, chargers) -> dict:
    return {
        "key": key,
        "name": name,
        "short_name": short,
        "address": address,
        "lat": lat,
        "lng": lng,
        "corridor_km": km,
        "amenities": amenities,
        "chargers": chargers,
    }


# `key` builds each charger's ocpp_id, so never change it after seeding.
CORRIDOR_STATIONS = [
    _corridor(
        "PUN",
        "Shivajinagar, Pune",
        "Pune",
        "Shivajinagar, Pune 411005",
        18.5308,
        73.8475,
        0,
        ["restroom", "cafe"],
        _chargers("P", DC60, DC60, AC22, AC22),
    ),
    _corridor(
        "HIN",
        "Hinjewadi IT Park",
        "Hinjewadi",
        "Hinjewadi Phase 1, Pune 411057",
        18.5913,
        73.7389,
        18,
        ["restroom", "cafe", "wifi"],
        _chargers("H", DC60, DC60, AC22),
    ),
    _corridor(
        "TAL",
        "Talegaon toll plaza",
        "Talegaon",
        "Talegaon toll plaza, Pune district",
        18.7350,
        73.6750,
        35,
        ["restroom"],
        _chargers("T", DC30, AC22),
    ),
    _corridor(
        "LON",
        "Lonavala food plaza",
        "Lonavala",
        "Expressway food plaza, Lonavala 410401",
        18.7546,
        73.4062,
        65,
        ["restroom", "food_court", "parking"],
        _chargers("L", DC60, DC60),
    ),
    _corridor(
        "KHA",
        "Khalapur rest stop",
        "Khalapur",
        "Khalapur rest area, Raigad district",
        18.8260,
        73.2800,
        90,
        ["restroom", "food_court"],
        _chargers("K", DC60, DC30),
    ),
    _corridor(
        "PAN",
        "Panvel junction",
        "Panvel",
        "Panvel junction, Navi Mumbai 410206",
        18.9894,
        73.1175,
        120,
        ["restroom", "shop"],
        _chargers("N", DC60, DC60, AC22),
    ),
]

# (area, lat, lng, chargers)
_CITY = [
    ("Kothrud", 18.5074, 73.8077, (AC22, AC22, DC30)),
    ("Baner", 18.5590, 73.7868, (DC60, AC22, AC22)),
    ("Aundh", 18.5580, 73.8075, (AC22, DC30)),
    ("Viman Nagar", 18.5679, 73.9143, (DC60, DC60, AC22)),
    ("Kharadi", 18.5515, 73.9475, (DC60, AC22, AC22)),
    ("Hadapsar", 18.5089, 73.9260, (DC30, AC22)),
    ("Magarpatta", 18.5158, 73.9272, (AC22, AC22, DC60)),
    ("Koregaon Park", 18.5362, 73.8940, (AC22, DC30)),
    ("Wakad", 18.5975, 73.7700, (DC60, DC30, AC22)),
    ("Pimpri", 18.6279, 73.8009, (DC30, AC22, AC22)),
    ("Katraj", 18.4529, 73.8660, (AC22, DC30)),
    ("Swargate", 18.5018, 73.8636, (DC60, AC22)),
    ("Deccan Gymkhana", 18.5167, 73.8415, (AC22, AC22)),
    ("Bavdhan", 18.5156, 73.7815, (AC22, DC30)),
    ("Warje", 18.4808, 73.8000, (AC22, AC22, DC30)),
    ("Yerawada", 18.5529, 73.8796, (DC60, AC22)),
    ("Kondhwa", 18.4695, 73.8890, (AC22, DC30)),
    ("Camp", 18.5158, 73.8790, (AC22, AC22, DC60)),
]

CITY_STATIONS = [
    {
        "key": f"PNQ{n:02d}",
        "name": f"{area} charging hub",
        "short_name": area,
        "address": f"{area}, Pune",
        "lat": lat,
        "lng": lng,
        "corridor_km": None,
        "amenities": ["parking"],
        "chargers": _chargers("C", *specs),
    }
    for n, (area, lat, lng, specs) in enumerate(_CITY, start=1)
]

# New stations have independent tariffs for comparable bays. Coordinates describe
# approximate neighbourhoods and interchanges, with fictional charging facilities.
PILOT_CITY_STATIONS = [
    _corridor(
        key,
        name,
        locality,
        f"{locality}, Pune",
        lat,
        lng,
        None,
        ["parking"],
        _chargers("C", LECCS, LECCS, AC22, DC30),
    )
    for key, name, locality, lat, lng in [
        ("PC01", "Shivajinagar Market Parking", "Shivajinagar", 18.5269, 73.8498),
        ("PC02", "Erandwane Retail Parking", "Erandwane", 18.5037, 73.8311),
        ("PC03", "Karve Nagar Market Parking", "Karve Nagar", 18.4891, 73.8192),
        ("PC04", "Balewadi Office Park", "Balewadi", 18.5784, 73.7752),
        ("PC05", "Pashan Retail Hub", "Pashan", 18.5381, 73.7926),
        ("PC06", "Ravet Transit Parking", "Ravet", 18.6510, 73.7445),
        ("PC07", "Nigdi Market Parking", "Nigdi", 18.6550, 73.7756),
        ("PC08", "Vishrantwadi Retail Plaza", "Vishrantwadi", 18.5752, 73.8794),
        ("PC09", "Wagholi Market Parking", "Wagholi", 18.5772, 73.9801),
        ("PC10", "Mundhwa Office Parking", "Mundhwa", 18.5383, 73.9316),
        ("PC11", "Wanowrie Retail Courtyard", "Wanowrie", 18.4853, 73.9015),
        ("PC12", "Dhayari Market Parking", "Dhayari", 18.4423, 73.8116),
    ]
]

PILOT_CORRIDOR_STATIONS = [
    _corridor(
        key,
        name,
        locality,
        f"{locality}, Pune–Mumbai corridor",
        lat,
        lng,
        km,
        ["parking", "restroom"],
        _chargers("B", DC60, DC60, AC22),
    )
    for key, name, locality, lat, lng, km in [
        ("PH01", "Urse Service Plaza", "Urse", 18.7094, 73.6575, 39),
        ("PH02", "Kamshet Food Plaza", "Kamshet", 18.7620, 73.5440, 51),
        ("PH03", "Khopoli Service Court", "Khopoli", 18.7922, 73.3345, 81),
        ("PH04", "Kalamboli Transit Plaza", "Kalamboli", 19.0261, 73.1048, 128),
    ]
]

DC_TARIFFS = {"PH01": 24, "PH02": 18, "PH03": 19, "PH04": 26}
LECCS_BRANDS = ["Ather", "Hero VIDA"]


def tariff(key: str, charger_type: str, connector: str) -> Decimal:
    if connector == "LECCS":
        return Decimal(12 if int(key[-2:]) % 2 else 16)
    if charger_type == "DC" and key in DC_TARIFFS:
        return Decimal(DC_TARIFFS[key])
    return PRICE_PER_KWH[charger_type]
