"""Independent re-tabulation from paired outcomes. Only standard-library Python."""
import csv
import hashlib
import json
import math
import pathlib
import statistics
import sys

root = pathlib.Path("benchmarks/results/conservative-hybrid")
folder = root / (sys.argv[1] if len(sys.argv) > 1 else "main")
summary = json.loads((folder / "summary.json").read_text())
rows = list(csv.DictReader((folder / "pairs.csv").open()))
assert len(rows) == len(set(r["layoutSHA256"] for r in rows)) == 20000
assert len(set(r["seed"] for r in rows)) == 20000

def upper(k, n, level):
    z = statistics.NormalDist().inv_cdf(level)
    return (k + z*z/2 + z*math.sqrt(k*(1-k/n) + z*z/4))/(n+z*z)

def check(a, b):
    assert abs(a-b) < 1e-7, (a,b)

def quantile(x, percent):
    return statistics.quantiles(x, n=100, method="inclusive")[percent-1]

table = []
for i, pop in enumerate(["uniform","edge","corner","interior","smallEdge"]):
    group = [r for r in rows if r["pop"] == pop]
    stats = summary["summary"][i]
    assert len(group) == 4000 and stats["pop"] == pop
    for j,r in enumerate(group):
        assert int(r["index"]) == j
        assert int(r["seed"]) == 3600000001 + 41000003*i + 7919*j
        assert bool(r["diversity5"]) == (j < 60)
    for arm, name in [("diversity","candidate"),("guard","guard")]:
        x = [int(r[arm])-int(r["standard"]) for r in group]
        k = sum(v>=15 for v in x)
        target = stats[name]
        check(statistics.mean(x),target["mean"])
        check(statistics.stdev(x),target["sd"])
        for q in (90,95,99):
            check(quantile(x,q),target["p"+str(q)])
        for j in [5,10,15,20]:
            assert sum(v>=j for v in x)==target["tails"][str(j)]["k"]
        assert [sum(v<0 for v in x),x.count(0),sum(v>0 for v in x)] == target["counts"]
        check(upper(k,len(x),.95),target["tails"]["15"]["upper95"])
        check(upper(k,len(x),.99),target["tails"]["15"]["upper99"])
        assert max(x)==target["max"] and min(x)==target["min"]
        table.append(dict(pop=pop,arm=arm,n=len(x),delta=statistics.mean(x),sd=statistics.stdev(x),
                          severe=k,upper95=upper(k,len(x),.95),upper99=upper(k,len(x),.99)))
    for result in stats["policies"]:
        check(statistics.mean(int(r[result["arm"]]) for r in group),result["shots"]["mean"])
    if pop=="edge":
        both = [r for r in group if r["A3"]==r["D4"]=="1"]
        expected=json.loads((folder/"diagnostics.json").read_text())["subgroups"][0]["group"]
        assert len(both)==expected["n"]
        assert sum(int(r["diversity"])-int(r["standard"])>=15 for r in both)==expected["risk"]["k"]

decisions = sum(int(r[a]) for r in rows for a in ("standard","guard","diversity"))
assert decisions == summary["primaryDecisions"]
assert sum(int(r[a+str(i)]) for r in rows if r["guard1"] for a in ("guard","diversity")
           for i in range(1,6)) == summary["streamDecisions"]
for arm in ("guard","diversity"):
    check(statistics.mean(int(r[arm])-int(r["standard"]) for r in rows),
          summary["balanced"]["guard" if arm=="guard" else "hybrid"]["delta"])
manifest=json.loads((folder/"manifest.json").read_text())
for source,digest in manifest["hashes"].items():
    assert hashlib.sha256(pathlib.Path(source).read_bytes()).hexdigest()==digest
(folder/"crosscheck.json").write_text(json.dumps(dict(rows=len(rows),table=table,
    sourceFiles=len(manifest["hashes"]),primaryDecisions=decisions),indent=2)+"\n")
print("Independent paired means, tails, subgroup, denominators and hashes match.")
