from PIL import Image

from chibi_weaver.images import split_grid


def test_split_grid_keeps_odd_generated_sheet_pixels() -> None:
    sheet = Image.new("RGB", (1983, 793), (0, 255, 0))
    cells = split_grid(sheet, 4, 1)
    assert sum(cell.width for cell in cells) == 1983
    assert max(cell.width for cell in cells) - min(cell.width for cell in cells) <= 1
    assert {cell.height for cell in cells} == {793}
