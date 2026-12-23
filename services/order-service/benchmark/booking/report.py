"""Builds report.html / report.md from the e2e result JSON and the JMeter dashboard statistics."""
import argparse
import html
import json
import os

parser = argparse.ArgumentParser()
parser.add_argument("--e2e", required=True)
parser.add_argument("--jmeter-dir")
parser.add_argument("--jmeter-meta")
parser.add_argument("--out", required=True)
args = parser.parse_args()

with open(args.e2e, encoding="utf-8") as f:
    e2e = json.load(f)

jmeter = None
if args.jmeter_dir and os.path.exists(os.path.join(args.jmeter_dir, "statistics.json")):
    with open(os.path.join(args.jmeter_dir, "statistics.json"), encoding="utf-8") as f:
        stats = json.load(f)
    total = stats.get("Total") or next(iter(stats.values()))
    meta = {}
    if args.jmeter_meta and os.path.exists(args.jmeter_meta):
        with open(args.jmeter_meta, encoding="utf-8") as f:
            meta = json.load(f)
    jmeter = {
        "samples": total["sampleCount"],
        "errors": total["errorCount"],
        "error_pct": round(total["errorPct"], 2),
        "throughput": round(total["throughput"], 1),
        "mean": round(total["meanResTime"], 1),
        "p50": round(total["medianResTime"], 1),
        "p90": round(total["pct1ResTime"], 1),
        "p95": round(total["pct2ResTime"], 1),
        "p99": round(total["pct3ResTime"], 1),
        "max": round(total["maxResTime"], 1),
        **meta,
    }

passed = e2e["passed"]
verdict = "ĐẠT" if passed else "KHÔNG ĐẠT"


def fmt(value):
    if isinstance(value, dict):
        return ", ".join(f"{k}: {fmt(v)}" for k, v in value.items())
    return str(value)


md = [f"# Báo cáo benchmark luồng đặt vé — {verdict}", "",
      f"- Thời gian: {e2e['started_at']} → {e2e['finished_at']}",
      f"- Hệ thống: `{e2e['base_url']}`",
      f"- Kiểm tra đúng đắn: **{e2e['checks_total'] - e2e['checks_failed']}/{e2e['checks_total']} đạt**", ""]
if jmeter:
    md += ["## Thông lượng (JMeter, POST /api/orders)", "",
           "| Requests | Lỗi | Throughput | Trung bình | p50 | p90 | p95 | p99 | Max |",
           "|---|---|---|---|---|---|---|---|---|",
           f"| {jmeter['samples']} | {jmeter['errors']} ({jmeter['error_pct']}%) | {jmeter['throughput']} req/s "
           f"| {jmeter['mean']} ms | {jmeter['p50']} ms | {jmeter['p90']} ms | {jmeter['p95']} ms | {jmeter['p99']} ms | {jmeter['max']} ms |", ""]
    if "stock" in jmeter:
        md += [f"Tồn kho test {jmeter['stock']} vé, {jmeter.get('threads')} luồng × {jmeter.get('loops')} lần. "
               f"Đơn được nhận: {jmeter.get('accepted')} — tồn kho Redis còn {jmeter.get('redis_after')} "
               f"(bán vượt: {'CÓ' if jmeter.get('oversold') else 'không'}).", ""]
md += ["## Kiểm tra đúng đắn khi tải cao", ""]
for i, p in enumerate(e2e["phases"], 1):
    ok = all(c["ok"] for c in p["checks"])
    md += [f"### {i}. {p['name']} — {'✅' if ok else '❌'}", f"_{p['description']}_", ""]
    for k, v in p["metrics"].items():
        md.append(f"- {k}: {fmt(v)}")
    for c in p["checks"]:
        md.append(f"- {'✅' if c['ok'] else '❌'} {c['message']}")
    md.append("")

os.makedirs(args.out, exist_ok=True)
with open(os.path.join(args.out, "report.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(md))

esc = html.escape
rows = []
for i, p in enumerate(e2e["phases"], 1):
    ok = all(c["ok"] for c in p["checks"])
    checks = "".join(f'<li class="{"ok" if c["ok"] else "bad"}">{"✔" if c["ok"] else "✘"} {esc(c["message"])}</li>' for c in p["checks"])
    metrics = "".join(f"<li><b>{esc(k)}</b>: {esc(fmt(v))}</li>" for k, v in p["metrics"].items())
    rows.append(f'<section class="phase {"ok" if ok else "bad"}"><h3>{i}. {esc(p["name"])}</h3>'
                f'<p class="desc">{esc(p["description"])}</p><ul class="metrics">{metrics}</ul><ul>{checks}</ul></section>')

jm_html = ""
if jmeter:
    cells = [("Requests", jmeter["samples"]), ("Lỗi", f"{jmeter['errors']} ({jmeter['error_pct']}%)"),
             ("Throughput", f"{jmeter['throughput']} req/s"), ("Trung bình", f"{jmeter['mean']} ms"),
             ("p50", f"{jmeter['p50']} ms"), ("p95", f"{jmeter['p95']} ms"), ("p99", f"{jmeter['p99']} ms"),
             ("Max", f"{jmeter['max']} ms")]
    tiles = "".join(f'<div class="tile"><div class="k">{k}</div><div class="v">{esc(str(v))}</div></div>' for k, v in cells)
    extra = ""
    if "stock" in jmeter:
        extra = (f"<p>Tồn kho test <b>{jmeter['stock']}</b> vé, {jmeter.get('threads')} luồng × {jmeter.get('loops')} lần. "
                 f"Đơn được nhận <b>{jmeter.get('accepted')}</b>, tồn kho Redis còn <b>{jmeter.get('redis_after')}</b> — "
                 f"bán vượt: <b>{'CÓ' if jmeter.get('oversold') else 'không'}</b>.</p>")
    jm_html = (f'<h2>Thông lượng — JMeter, POST /api/orders</h2><div class="tiles">{tiles}</div>{extra}'
               f'<p><a href="jmeter/index.html">Mở dashboard JMeter chi tiết</a></p>')

page = f"""<!doctype html><html lang="vi"><head><meta charset="utf-8">
<title>Booking benchmark {esc(e2e['started_at'])}</title>
<style>
body{{font:14px/1.5 system-ui,Segoe UI,sans-serif;max-width:1000px;margin:24px auto;padding:0 16px;color:#1f2328}}
h1{{margin-bottom:4px}} .verdict{{display:inline-block;padding:4px 12px;border-radius:6px;color:#fff;
background:{"#1a7f37" if passed else "#cf222e"};font-weight:600}}
.meta{{color:#59636e}} .tiles{{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}}
.tile{{border:1px solid #d1d9e0;border-radius:8px;padding:8px 12px}} .tile .k{{color:#59636e;font-size:12px}}
.tile .v{{font-size:18px;font-weight:600}} .phase{{border-left:4px solid #1a7f37;padding:4px 16px;margin:16px 0;background:#f6f8fa}}
.phase.bad{{border-color:#cf222e}} .desc{{color:#59636e;margin:0}} li.ok{{color:#1a7f37}} li.bad{{color:#cf222e;font-weight:600}}
ul{{padding-left:20px}} .metrics{{color:#1f2328}}
</style></head><body>
<h1>Báo cáo benchmark luồng đặt vé</h1>
<p><span class="verdict">{verdict}</span> &nbsp; {e2e['checks_total'] - e2e['checks_failed']}/{e2e['checks_total']} kiểm tra đạt</p>
<p class="meta">{esc(e2e['started_at'])} → {esc(e2e['finished_at'])} · {esc(e2e['base_url'])}</p>
{jm_html}
<h2>Kiểm tra đúng đắn khi tải cao</h2>
{''.join(rows)}
</body></html>"""
with open(os.path.join(args.out, "report.html"), "w", encoding="utf-8") as f:
    f.write(page)
print(os.path.join(args.out, "report.html"))
