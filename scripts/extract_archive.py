#!/usr/bin/env python3
"""Convert the local Dion archive topic cards to the browser's data format."""

import argparse
from dataclasses import dataclass, field
from datetime import date
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
import unicodedata


ROOT = Path(__file__).resolve().parents[1]
SOURCE_NAME = "디온(Dion) 아카이브 - Nclex 기출 복기 v2026.09.html"
OUTPUT_NAME = ".nclex-local-archive.json"
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
IGNORED_TAGS = {"iframe", "object", "script", "style", "template"}
DATE_PATTERN = re.compile(r"(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)")


def normalize(text):
    return unicodedata.normalize("NFC", text)


@dataclass
class Element:
    tag: str
    attrs: dict[str, str | None] = field(default_factory=dict)
    children: list["Element | str"] = field(default_factory=list)

    def has_class(self, name):
        return name in (self.attrs.get("class") or "").split()


class ArchiveParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Element("#document")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        element = Element(tag, dict(attrs))
        self.stack[-1].children.append(element)
        if tag not in VOID_TAGS:
            self.stack.append(element)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Element(tag, dict(attrs)))

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def elements(element):
    pending = [element]
    while pending:
        current = pending.pop()
        if current.tag in IGNORED_TAGS:
            continue
        yield current
        pending.extend(child for child in reversed(current.children) if isinstance(child, Element))


def find(element, *, tag=None, class_name=None):
    return next((
        child for child in elements(element) if child is not element
        and (tag is None or child.tag == tag)
        and (class_name is None or child.has_class(class_name))
    ), None)


def runs(nodes, excluded=(), bold=False):
    result = []

    def append(text, strong):
        text = re.sub(r"\s+", " ", normalize(text))
        if not result or result[-1]["text"].endswith(" "):
            text = text.lstrip(" ")
        if not text:
            return
        if result and result[-1].get("bold", False) == strong:
            result[-1]["text"] += text
        else:
            result.append({"text": text, "bold": True} if strong else {"text": text})

    def visit(children, strong):
        for child in children:
            if isinstance(child, str):
                append(child, strong)
            elif child.tag not in IGNORED_TAGS and not any(child.has_class(name) for name in excluded):
                if child.tag == "br":
                    append(" ", strong)
                else:
                    visit(child.children, strong or child.tag in {"b", "strong"})

    visit(nodes, bold)
    if result:
        result[-1]["text"] = result[-1]["text"].rstrip()
        if not result[-1]["text"]:
            result.pop()
    return result


def plain(element, excluded=()):
    return "".join(run["text"] for run in runs(element.children, excluded)) if element else ""


def paragraphs(element, excluded=()):
    blocks = []
    pending = []

    def flush():
        block = runs(pending, excluded)
        if block:
            blocks.append(block)
        pending.clear()

    for child in element.children:
        if isinstance(child, Element) and any(child.has_class(name) for name in excluded):
            continue
        if isinstance(child, Element) and child.tag in {"p", "div"}:
            flush()
            blocks.extend(paragraphs(child, excluded))
        else:
            pending.append(child)
    flush()
    return blocks


def occurrence(element):
    raw = plain(element)
    matches = DATE_PATTERN.findall(raw)
    exact_date = None
    if len(matches) == 1:
        try:
            exact_date = date.fromisoformat(matches[0]).isoformat()
        except ValueError:
            pass
    return {"raw": raw, "date": exact_date}


def topic(card, category_id):
    head = find(card, class_name="card-head")
    body = find(card, class_name="card-body")
    footer = find(card, class_name="occ-row")
    if head is None or body is None or footer is None:
        raise ValueError(f"{category_id}: required card structure is missing")
    heading = find(head, tag="h3")
    tag = plain(find(head, class_name="tag"))
    title = plain(heading, ("en",))
    english_title = plain(find(heading, class_name="en")) if heading else ""
    content = paragraphs(body, ("co", "flag"))
    if not title or not english_title or not tag or not content:
        raise ValueError(f"{category_id}: card title, tag or body is missing")

    identity = f"{category_id}\0{title}\0{english_title}"
    topic_id = f"{category_id}-{sha256(identity.encode('utf-8')).hexdigest()[:16]}"
    first = "".join(run["text"] for run in content[0])
    return {
        "id": topic_id,
        "categoryId": category_id,
        "title": title,
        "englishTitle": english_title,
        "tag": tag,
        "summary": first if len(first) <= 160 else first[:159].rstrip() + "…",
        "paragraphs": content,
        "situations": [
            block for element in elements(card) if element.has_class("co")
            for block in paragraphs(element, ("co-title",))
        ],
        "notes": [
            block for element in elements(card) if element.has_class("flag")
            for block in paragraphs(element)
        ],
        "occurrences": [
            occurrence(element) for element in elements(footer) if element.has_class("occ")
        ],
    }


def extract(source):
    parser = ArchiveParser()
    parser.feed(source)
    parser.close()
    categories = []
    topics = []
    category_ids = set()
    category_id = None
    for element in elements(parser.root):
        if element.has_class("sec"):
            category_id = element.attrs.get("id")
            label = plain(find(element, tag="h2"))
            if not category_id or not label or category_id in category_ids:
                raise ValueError("Archive section is missing an ID or title, or its ID is duplicated")
            category_ids.add(category_id)
            categories.append({"id": category_id, "label": label})
        elif element.has_class("card"):
            if category_id is None:
                raise ValueError("An archive card appears before its section")
            topics.append(topic(element, category_id))

    if not categories or not topics:
        raise ValueError("No archive categories or topic cards were found")
    if len({item["id"] for item in topics}) != len(topics):
        raise ValueError("Two cards share a category and bilingual title")
    return {
        "source": {"title": plain(find(parser.root, tag="title")) or "학습 아카이브"},
        "categories": categories,
        "topics": topics,
    }


def default_source():
    matches = [path for path in ROOT.iterdir() if path.is_file() and normalize(path.name) == SOURCE_NAME]
    if len(matches) != 1:
        raise ValueError(f"Expected one local copy of {SOURCE_NAME}; specify --input")
    return matches[0]


def write_data(output, data):
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False) as handle:
            temporary = Path(handle.name)
            json.dump(data, handle, ensure_ascii=False, separators=(",", ":"))
            handle.write("\n")
        temporary.replace(output)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="Path to the local archive HTML")
    parser.add_argument("--output", type=Path, default=ROOT / OUTPUT_NAME, help="Path to the generated JSON")
    args = parser.parse_args()
    try:
        source = args.input if args.input is not None else default_source()
        if source.resolve() == args.output.resolve():
            raise ValueError("Input and output paths must differ")
        data = extract(source.read_text(encoding="utf-8-sig"))
        write_data(args.output, data)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")

    topics = data["topics"]
    occurrences = sum(len(item["occurrences"]) for item in topics)
    print(f"Wrote {len(data['categories'])} categories, {len(topics)} topics, and {occurrences} occurrences.")


if __name__ == "__main__":
    main()
