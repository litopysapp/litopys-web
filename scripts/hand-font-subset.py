"""
Урізаний Litopys-1 для рукописних написів сайту (--f-hand у Layout.astro): лише кирилиця,
цифри й розділові знаки, що трапляються на головній (там усі рукописні написи, частину
пише скрипт — тому береться весь файл, а не лише розмітка). Повний платний шрифт на сайт не йде.

  python scripts/hand-font-subset.py <тека з Litopys-1-1.otf>

Змінили рукописні написи на головній — запустіть знову, інакше нові літери впадуть на Caveat.
"""
import os
import sys

from fontTools import subset

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "src", "pages", "index.astro")
OUT = os.path.join(ROOT, "public", "fonts", "litopys-1-hand.woff")

src = open(SRC, encoding="utf-8").read()
# латиницю (код сторінки) відкидаємо; кирилиця, цифри, розділові знаки — лишаються
chars = {c for c in src if not c.isspace() and not ("a" <= c.lower() <= "z")}
text = "".join(sorted(chars)) + " "
for c in "Дай пальцям вижити.Один почерк.Секретар20.11":
    assert c in text, f"символу «{c}» немає — перевірте {SRC}"

opts = subset.Options()
opts.flavor = "woff"  # woff2 потребує модуля brotli
opts.layout_features = ["*"]
opts.name_IDs = ["*"]
font = subset.load_font(os.path.join(sys.argv[1], "Litopys-1-1.otf"), opts)
sub = subset.Subsetter(opts)
sub.populate(text=text)
sub.subset(font)
subset.save_font(font, OUT, opts)
print("ok", len(text), "символів,", os.path.getsize(OUT), "байт")
