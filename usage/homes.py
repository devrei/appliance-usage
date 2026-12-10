"""Which appliance is on which plug in each REFIT home.

From the dataset's CLEAN_READ_ME_081116.txt. Brands and models are left out on
purpose; "Site" (a plug feeding several devices, e.g. TV + set-top box) is
kept in the name. None means the readme lists the plug as unknown or nothing
was recorded on it.
"""

APPLIANCES = {
    1: ["Fridge", "Freezer 1", "Freezer 2", "Washer-dryer", "Washing machine", "Dishwasher",
        "Computer", "TV site", "Electric heater"],
    2: ["Fridge-freezer", "Washing machine", "Dishwasher", "TV site", "Microwave", "Toaster",
        "Hi-fi", "Kettle", "Overhead fan"],
    3: ["Toaster", "Fridge-freezer", "Freezer", "Tumble dryer", "Dishwasher", "Washing machine",
        "TV site", "Microwave", "Kettle"],
    4: ["Fridge", "Freezer", "Fridge-freezer", "Washing machine 1", "Washing machine 2",
        "Desktop computer", "TV site", "Microwave", "Kettle"],
    5: ["Fridge-freezer", "Tumble dryer", "Washing machine", "Dishwasher", "Desktop computer",
        "TV site", "Microwave", "Kettle", "Toaster"],
    6: ["Freezer", "Washing machine", "Dishwasher", "Computer 1", "TV and satellite", "Microwave",
        "Kettle", "Toaster", "Computer 2"],
    7: ["Fridge", "Freezer 1", "Freezer 2", "Tumble dryer", "Washing machine", "Dishwasher",
        "TV site", "Toaster", "Kettle"],
    8: ["Fridge", "Freezer", "Washer-dryer", "Washing machine", "Toaster", "Computer",
        "TV site", "Microwave", "Kettle"],
    9: ["Fridge-freezer", "Washer-dryer", "Washing machine", "Dishwasher", "TV site",
        "Microwave", "Kettle", "Hi-fi", "Electric heater"],
    10: ["Blender", "Toaster", "Chest freezer", "Fridge-freezer", "Washing machine", "Dishwasher",
         "TV site", "Microwave", "Food mixer"],
    11: ["Fridge", "Fridge-freezer", "Washing machine", "Dishwasher", "Computer site",
         "Microwave", "Kettle", "Router", "Hi-fi"],
    12: ["Fridge-freezer", None, None, "Computer site", "Microwave", "Kettle", None, None, None],
    13: ["TV site", "Freezer", "Washing machine", "Dishwasher", None, "Network site",
         "Microwave 1", "Microwave 2", "Kettle"],
    15: ["Fridge-freezer", "Tumble dryer", "Washing machine", "Dishwasher", "Computer site",
         "TV site", "Microwave", "Hi-fi", "Toaster"],
    16: ["Fridge-freezer 1", "Fridge-freezer 2", "Electric heater 1", "Electric heater 2",
         "Washing machine", "Dishwasher", "Computer site", "TV site", "Dehumidifier"],
    17: ["Freezer", "Fridge-freezer", "Tumble dryer", "Washing machine", "Computer site",
         "TV site", "Microwave", "Kettle", "Bedroom TV site"],
    18: ["Garage fridge", "Garage freezer", "Fridge-freezer", "Garage washer-dryer",
         "Washing machine", "Dishwasher", "Desktop computer", "TV site", "Microwave"],
    19: ["Fridge-freezer", "Washing machine", "TV site", "Microwave", "Kettle", "Toaster",
         "Bread maker", "Games console", "Hi-fi"],
    20: ["Fridge", "Freezer", "Tumble dryer", "Washing machine", "Dishwasher", "Computer site",
         "TV site", "Microwave", "Kettle"],
    21: ["Fridge-freezer", "Tumble dryer", "Washing machine", "Dishwasher", "Food mixer",
         "TV", "Kettle", "Vivarium", "Pond pump"],
}

# The homes the replay keeps at full detail.
REPLAY_HOMES = [2, 19, 9]

# Appliance groups for the supplier view, in the order they stack on its chart.
# Washing can usually wait for a cheaper hour; the others mostly cannot.
CATEGORIES = [
    ("cold", "Fridges and freezers", ("fridge", "freezer")),
    ("screens", "Screens and computers", ("tv", "computer", "console", "hi-fi", "router", "network")),
    ("cooking", "Small cooking", ("kettle", "toaster", "microwave", "blender", "mixer", "bread maker")),
    ("washing", "Washing and drying", ("wash", "dryer")),
    ("heating", "Heaters and fans", ("heater", "fan", "dehumidifier")),
    ("other", "Other plugs", ("vivarium", "pond pump")),
]
SHIFTABLE = "washing"


def category(name):
    """The CATEGORIES key for an appliance name, or None if it fits no group."""
    low = name.lower()
    for key, _, words in CATEGORIES:
        if any(w in low for w in words):
            return key
    return None
