"""The counting rules the builders and the query tools share, so a figure means the same thing everywhere.

web/js/lib/rules.js holds the same values for the pages.
"""

FULL = 0.9  # a day with at least this share of it recorded counts as complete; averages use complete days only
MIN_HOMES = 3  # fewer homes than this with a kind of appliance and comparing across homes says nothing
MIN_FULL_DAYS = {"week": 4, "month": 10}  # complete days a week or a month needs before it is averaged or ranked
# The evening peak, 16:00-19:00: the "red band" many UK network operators charge most for.
# Start and end hours, the end not included: the hours themselves are range(*PEAK), so 16, 17 and 18.
PEAK = (16, 19)
