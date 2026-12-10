# Appliance image prompts

One realistic picture for each appliance type in the three replay homes. The
page shows them in the history list, about 36 px wide, so each one must read
clearly when small.

`microwave.png` is already here (from the Plug Sense project) and sets the
style. Save each new image in this folder under the file name in the table.

## Style prompt (paste first, every time)

> Studio product photograph of a single household appliance, centred, filling about two thirds of the frame.
> Square image, 1024×1024. Three-quarter view from slightly above, turned slightly to the left.
> Plain soft light-grey background, soft even lighting, gentle shadow underneath.
> Realistic, sharp, natural colours, ordinary everyday model from around 2013, as found in a UK home, clean but not brand new.
> No text, letters, numbers, logos, brand names, badges, stickers, watermarks, people or hands.
> If a mains plug is visible it is a UK three-pin plug.
> Subject: [SUBJECT DESCRIPTION]

Tips:
- Attach `microwave.png` to every request with "Match the style, background, lighting and camera angle of the attached image exactly".
- Keep them at a similar visual size, even though a toaster is much smaller than a fridge-freezer: each should fill about two thirds of its square.
- Describe generic designs only; never copy a real product or brand look. This matters most for the games console.
- Reject an image with any readable text or logo (check dials, displays, buttons and plugs closely), a second subject, or a busy background.

## Images

| File | Appliance | Subject description |
|---|---|---|
| `fridge-freezer.png` | Fridge-freezer | Tall freestanding fridge-freezer in white, fridge door on top and a smaller freezer door below, plain vertical handles, doors closed |
| `washing-machine.png` | Washing machine (also used for the washer-dryer) | Front-loading washing machine in white, round door with a clear glass porthole, empty drum, plain control dial and blank buttons on the top panel, no display text |
| `dishwasher.png` | Dishwasher | Freestanding full-size dishwasher in white, door closed, plain handle and blank buttons along the top edge |
| `tv.png` | TV with set-top box | Flat-screen television about 40 inches on a small stand, dark blank screen, with a small black set-top box sitting in front of its stand |
| `toaster.png` | Toaster | Two-slice pop-up toaster in brushed steel, lever up, empty slots, plain round browning dial without numbers |
| `kettle.png` | Kettle | Cordless electric jug kettle in white plastic on its round power base, lid closed, small water window without markings |
| `hifi.png` | Hi-fi | Compact micro hi-fi system in black and silver: a small centre unit with a CD tray and blank dark display, between two small bookshelf speakers |
| `fan.png` | Overhead fan | White ceiling fan with four plain blades and a central motor housing with a light bowl, seen from slightly below, isolated |
| `bread-maker.png` | Bread maker | Countertop bread maker in white, rectangular with rounded corners, lid closed with a small viewing window, blank control panel |
| `games-console.png` | Games console | Plain matte-black rectangular home games console lying flat, with one generic dark wireless game controller in front of it; deliberately generic shapes, not resembling any real product |
| `heater.png` | Electric heater | White oil-filled column radiator on small castors, with a plain control dial without numbers on its side panel |

## After generating

Tell Claude the files are in place. They will be shrunk to small web images
(320 px JPEG) for the page; the full-size originals stay out of the repository.
Each is shrunk to 250 px and padded to 320 px with its own backdrop grey, so the
appliance has room around it in a small tile:

    sips -Z 250 kettle.png -s format jpeg --out k.jpg
    sips --padToHeightWidth 320 320 --padColor CECDCF -s formatOptions 85 k.jpg --out kettle.jpg
