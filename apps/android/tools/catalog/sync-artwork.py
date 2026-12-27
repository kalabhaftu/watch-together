"""Convert the Web catalog's Watch illustrations into Android drawable assets.

Run from any directory with Pillow 13.0.0 installed. This is a development
utility and is not part of the Android build.
"""

from pathlib import Path

from PIL import Image, __version__


ROOT = Path(__file__).resolve().parents[4]
SOURCE = ROOT / "apps/web/public/room-catalog"
DESTINATION = ROOT / "apps/android/app/src/main/res/drawable-nodpi"
ARTWORK = {
    "chess": "chess",
    "pool": "pool",
    "color_cards": "color-cards",
    "play_cards": "holdem",
    "table_tennis": "table-tennis",
    "draw_battle": "draw-battle",
    "word_game": "word",
    "retro_party": "retro-party",
    "party_cards": "party-cards",
    "lawn_bowls": "lawn-bowls",
    "shuffleboard": "shuffleboard",
    "cornhole": "cornhole",
    "mini_golf": "mini-golf",
    "cosmic_kart": "cosmic-kart",
    "blast_arena": "blast-arena",
    "piano": "piano",
    "whiteboard": "whiteboard",
    "web_view": "web-view",
    "browser": "browser",
    "screen_share": "screen-share",
}


def sync_artwork() -> None:
    if __version__ != "13.0.0":
        raise SystemExit(f"Pillow 13.0.0 is required, found {__version__}")
    for target, source in ARTWORK.items():
        with Image.open(SOURCE / f"watch-{source}.png") as image:
            image = image.convert("RGB")
            image.thumbnail((800, 600), Image.Resampling.LANCZOS)
            image.save(DESTINATION / f"catalog_{target}.webp", quality=86, method=6)


if __name__ == "__main__":
    sync_artwork()
