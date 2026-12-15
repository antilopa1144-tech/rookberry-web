from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse, unquote

from lxml import html

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "apps" / "web" / "dist"


def url_for(path: Path) -> str:
    rel = path.relative_to(DIST).as_posix()
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("/index.html")]
    if rel.endswith(".html"):
        return "/" + rel[: -len(".html")]
    return "/" + rel


def resolve_internal(url: str) -> Path | None:
    path = unquote(urlparse(url).path)
    if path.startswith("/_astro/"):
        return DIST / path.lstrip("/")
    rel = path.lstrip("/")
    candidates = []
    if not rel:
        candidates.append(DIST / "index.html")
    else:
        candidates.append(DIST / rel)
        candidates.append(DIST / rel / "index.html")
        candidates.append(DIST / (rel + ".html"))
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


html_files = sorted(DIST.rglob("*.html"))
records: list[dict] = []
titles: dict[str, list[str]] = defaultdict(list)
descriptions: dict[str, list[str]] = defaultdict(list)
hreflang_map: dict[str, dict[str, str]] = {}
inbound: Counter[str] = Counter()
broken_links: list[tuple[str, str]] = []

for file in html_files:
    raw = file.read_text(encoding="utf-8")
    tree = html.fromstring(raw)
    url = url_for(file)
    title = (tree.xpath("string(//title)") or "").strip()
    desc = (tree.xpath("string(//meta[@name='description']/@content)") or "").strip()
    robots = (tree.xpath("string(//meta[@name='robots']/@content)") or "").strip()
    lang_attr = tree.get("lang") or ""
    h1s = tree.xpath("//h1")
    hreflangs = {
        el.get("hreflang"): el.get("href")
        for el in tree.xpath("//link[@rel='alternate'][@hreflang]")
    }
    if hreflangs:
        hreflang_map[url] = hreflangs

    imgs = tree.xpath("//img")
    imgs_missing_alt = [i.get("src", "") for i in imgs if i.get("alt") is None]
    imgs_missing_dims = [
        i.get("src", "")
        for i in imgs
        if not (i.get("width") and i.get("height"))
    ]
    imgs_lazy_above = []
    noindex = "noindex" in robots.lower()
    canonical = tree.xpath("string(//link[@rel='canonical']/@href)")

    jsonld_invalid = []
    for script in tree.xpath("//script[@type='application/ld+json']"):
        try:
            json.loads(script.text or "")
        except Exception as exc:  # noqa: BLE001
            jsonld_invalid.append(str(exc))

    # Rough accessible-name check for buttons.
    buttons_without_name = []
    for button in tree.xpath("//button"):
        name = (
            (button.get("aria-label") or "")
            + (button.get("title") or "")
            + "".join(button.itertext())
        ).strip()
        if not name:
            buttons_without_name.append(html.tostring(button, encoding="unicode")[:120])

    empty_links = []
    for a in tree.xpath("//a[@href]"):
        href = a.get("href") or ""
        if not href or href.startswith("#") or href.startswith("mailto:") or href.startswith("tel:"):
            continue
        if href.startswith("http"):
            if "rookberry.com" not in href:
                continue
        target = resolve_internal(href)
        if target is None:
            broken_links.append((url, href))
        else:
            turl = url_for(target)
            inbound[turl] += 1
        if not ("".join(a.itertext()).strip() or a.get("aria-label") or a.get("title")):
            if not a.xpath(".//img[@alt and normalize-space(@alt)]"):
                empty_links.append(href)

    records.append(
        {
            "url": url,
            "file": file.relative_to(DIST).as_posix(),
            "title": title,
            "title_len": len(title),
            "desc": desc,
            "desc_len": len(desc),
            "robots": robots,
            "noindex": noindex,
            "lang": lang_attr,
            "canonical": canonical,
            "h1_count": len(h1s),
            "h1": " | ".join("".join(h.itertext()).strip() for h in h1s),
            "hreflangs": hreflangs,
            "og_title": tree.xpath("string(//meta[@property='og:title']/@content)"),
            "og_image": tree.xpath("string(//meta[@property='og:image']/@content)"),
            "img_count": len(imgs),
            "imgs_missing_alt": imgs_missing_alt,
            "imgs_missing_dims": imgs_missing_dims,
            "buttons_without_name": buttons_without_name,
            "empty_links": empty_links,
            "jsonld_invalid": jsonld_invalid,
            "jsonld_count": len(tree.xpath("//script[@type='application/ld+json']")),
            "bytes": len(raw.encode("utf-8")),
            "words": len(re.findall(r"\w+", " ".join(tree.xpath("//main//text()")))),
            "has_skip_link": bool(tree.xpath("//a[contains(@href,'#main') or contains(@class,'skip')]")),
            "is_embed": url.startswith("/embed/"),
        }
    )
    if title:
        titles[title].append(url)
    if desc:
        descriptions[desc].append(url)

indexable = [r for r in records if not r["noindex"] and not r["is_embed"]]
duplicate_titles = {k: v for k, v in titles.items() if len(v) > 1}
duplicate_descs = {k: v for k, v in descriptions.items() if len(v) > 1}

# Sitemap URLs
sitemap = (DIST / "sitemap.xml").read_text(encoding="utf-8")
sitemap_urls = re.findall(r"<loc>(.*?)</loc>", sitemap)
indexable_urls = {r["url"] for r in indexable}
sitemap_paths = {urlparse(u).path or "/" for u in sitemap_urls}
sitemap_missing = sorted(indexable_urls - sitemap_paths)
sitemap_extra = sorted(sitemap_paths - indexable_urls)

# hreflang reciprocity for URLs that declare hreflang.
# Map canonical alternate URLs back to local paths -> verify each target declares same cluster.
hreflang_issues = []
for url, alts in hreflang_map.items():
    targets = {}
    for lang, href in alts.items():
        p = urlparse(href).path or "/"
        targets[lang] = p
        if p not in indexable_urls:
            hreflang_issues.append(f"{url} declares {lang} -> missing page {p}")
            continue
    for lang, p in targets.items():
        if lang == "x-default":
            continue
        other = hreflang_map.get(p)
        if not other:
            hreflang_issues.append(f"{url} -> {p} ({lang}), but target has no hreflang cluster")
        else:
            if url not in {urlparse(v).path for v in other.values()}:
                hreflang_issues.append(f"{url} -> {p} ({lang}) is not reciprocal")

# Noindex pages linked internally from indexable pages? (do rough)
noindex_paths = {r["url"] for r in records if r["noindex"]}
noindex_inbound = {p: inbound[p] for p in noindex_paths if inbound[p]}

summary = {
    "html_files": len(records),
    "indexable_html": len(indexable),
    "embeds": sum(1 for r in records if r["is_embed"]),
    "sitemap_urls": len(sitemap_urls),
    "duplicate_title_groups": len(duplicate_titles),
    "duplicate_desc_groups": len(duplicate_descs),
    "titles_over_60": sum(1 for r in indexable if r["title_len"] > 60),
    "titles_over_65": sum(1 for r in indexable if r["title_len"] > 65),
    "descs_over_160": sum(1 for r in indexable if r["desc_len"] > 160),
    "missing_desc": sum(1 for r in indexable if not r["desc"]),
    "h1_not_one": [(r["url"], r["h1_count"]) for r in indexable if r["h1_count"] != 1],
    "missing_canonical": [r["url"] for r in indexable if not r["canonical"]],
    "canonical_mismatch": [
        (r["url"], r["canonical"])
        for r in indexable
        if r["canonical"] and urlparse(r["canonical"]).path != r["url"]
    ],
    "sitemap_missing": sitemap_missing,
    "sitemap_extra": sitemap_extra,
    "hreflang_declaring_pages": len(hreflang_map),
    "hreflang_issues": hreflang_issues,
    "broken_links_count": len(broken_links),
    "broken_links_sample": broken_links[:40],
    "imgs_missing_alt": {
        r["url"]: r["imgs_missing_alt"] for r in records if r["imgs_missing_alt"]
    },
    "imgs_missing_dims": {
        r["url"]: r["imgs_missing_dims"] for r in records if r["imgs_missing_dims"]
    },
    "buttons_without_name": {
        r["url"]: r["buttons_without_name"] for r in records if r["buttons_without_name"]
    },
    "empty_links": {r["url"]: r["empty_links"] for r in records if r["empty_links"]},
    "invalid_jsonld": {r["url"]: r["jsonld_invalid"] for r in records if r["jsonld_invalid"]},
    "pages_with_jsonld": sum(1 for r in records if r["jsonld_count"]),
    "skip_link_pages": sum(1 for r in indexable if r["has_skip_link"]),
    "dup_titles": duplicate_titles,
    "dup_descs": {k[:80]: v for k, v in duplicate_descs.items()},
    "noindex_inbound": noindex_inbound,
    "newest_pages": [],
    "largest_html": sorted(
        ({"url": r["url"], "bytes": r["bytes"], "words": r["words"]} for r in records),
        key=lambda x: x["bytes"],
        reverse=True,
    )[:20],
    "shortest_main_copy": sorted(
        ({"url": r["url"], "words": r["words"]} for r in indexable),
        key=lambda x: x["words"],
    )[:15],
    "records": records,
}

out = ROOT / "audit" / "static-audit.json"
out.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")

print(json.dumps({k: v for k, v in summary.items() if k != "records"}, indent=2, ensure_ascii=False))
