#!/usr/bin/env python3
"""Galmuri 글꼴을 이 게임에 쓰이는 글자만 남겨 작게 만든다.

화면 글자를 새로 넣었다면 원본 글꼴로 다시 돌려야 한다.
원본은 a2a9166 커밋의 fonts/ 폴더나 Galmuri 배포본에서 받을 수 있다.

    pip install fonttools brotli
    python3 tools/subset-fonts.py 원본/Galmuri11.woff2 원본/Galmuri11-Bold.woff2

남기는 글자: 영문·숫자·기호, 자주 쓰는 한글 2,350자(KS X 1001), 한글 자모,
그리고 이 폴더의 html/js/css/md 에 들어 있는 모든 글자.
"""
import glob
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def wanted_text():
    chars = {chr(c) for c in range(0x20, 0x7F)}
    for hi in range(0xB0, 0xC9):
        for lo in range(0xA1, 0xFF):
            try:
                chars.add(bytes([hi, lo]).decode("euc-kr"))
            except UnicodeDecodeError:
                pass
    chars.update(chr(c) for c in range(0x3131, 0x318F))
    chars.update("·×→←↑↓✓✔★☆…“”‘’—–～•○●◆◇■□▲▼♥♡※")
    for path in glob.glob(os.path.join(ROOT, "**", "*"), recursive=True):
        if path.endswith((".html", ".js", ".css", ".md")) and os.path.isfile(path):
            with open(path, encoding="utf-8") as file:
                chars.update(file.read())
    return "".join(sorted(c for c in chars if c.isprintable()))


def main(sources):
    if not sources:
        sys.exit(__doc__)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as file:
        file.write(wanted_text())
        text_file = file.name
    for source in sources:
        name = os.path.basename(source)
        target = os.path.join(ROOT, "fonts", name)
        subprocess.run(["pyftsubset", source, "--text-file=" + text_file, "--flavor=woff2",
                        "--layout-features=*", "--output-file=" + target], check=True)
        print(name, os.path.getsize(source), "->", os.path.getsize(target), "bytes")
    os.unlink(text_file)


if __name__ == "__main__":
    main(sys.argv[1:])
