# Pulls the rules needed for Lock In's first frame (background, art, clock, search bar) out of style.css.
import re, sys
css = open(sys.argv[1]).read()
KEEP = re.compile(r"(:root|^\*$|^html\b|^body\b|\.hero|\.art\b|\.mums|\.orchid|\.lily|\.koi|\.clock\b|\.ampm|\.search\b|#search\b|\.search-logo|#searchLogo|\.hist\b|^\.hidden$|\.scroll-hint|#wall\b|#wallImg|no-art|has-wall|body\.boot|^input\b|^input,|^input:focus|@font-face)")
SKIP = re.compile(r"(\.hist li|\.set-|\.overlay|\.card|#content|\.cal|\.sched|\.task|\.note|\.skill|\.rem)")
def rules(text):
    i=0; out=[]
    while i < len(text):
        j=text.find("{", i)
        if j<0: break
        sel=text[i:j].strip()
        if sel.startswith("@media") or sel.startswith("@supports"):
            depth=1; k=j+1
            while depth and k<len(text):
                if text[k]=="{": depth+=1
                elif text[k]=="}": depth-=1
                k+=1
            inner=rules(text[j+1:k-1]); 
            if inner: out.append(sel+"{"+"".join(inner)+"}")
            i=k; continue
        if sel.startswith("@keyframes"):
            depth=1; k=j+1
            while depth and k<len(text):
                if text[k]=="{": depth+=1
                elif text[k]=="}": depth-=1
                k+=1
            i=k; continue
        k=text.find("}", j); body=text[j+1:k]
        sel_clean=re.sub(r"/\*.*?\*/","",sel,flags=re.S).strip()
        parts=[p.strip() for p in sel_clean.split(",")]
        keep=[p for p in parts if (KEEP.search(p) or p.startswith("@font-face")) and not SKIP.search(p)]
        if keep: out.append(",".join(keep)+"{"+body.strip()+"}")
        i=k+1
    return out
crit="".join(rules(re.sub(r"/\*.*?\*/","",css,flags=re.S)))


print(crit)
