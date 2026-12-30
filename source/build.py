#!/usr/bin/env python3
"""把 source/src/ 的 ES 模組打包成專案根目錄的 index.html（GitHub Pages 直接使用）
用法：python3 source/build.py"""
import re, pathlib, os

ROOT = pathlib.Path(__file__).parent
SRC = ROOT / 'src'
ORDER = ['constants', 'audio', 'simulation', 'renderer', 'net', 'engine', 'pegdata', 'pegdraw', 'peg', 'pegrun', 'pegwatch', 'mono', 'monoui', 'app']

def bundle():
    parts = []
    for name in ORDER:
        code = (SRC / f'{name}.js').read_text()
        bad = re.findall(r'^export\s+(?:const|let)\s+\w+\s*=[^;\n]*,\s*\w+\s*=', code, re.M)
        assert not bad, f'{name}: one export per line please: {bad}'
        exports = re.findall(r'^export\s+(?:async\s+)?(?:function|class|const|let)\s+(\w+)', code, re.M)
        for m in re.finditer(r'^export\s*\{([^}]*)\};?\s*$', code, re.M):
            exports += [x.strip() for x in m.group(1).split(',') if x.strip()]
        code = re.sub(r'^export\s*\{[^}]*\};?\s*$', '', code, flags=re.M)
        code = re.sub(r'^export\s+', '', code, flags=re.M)

        def imp(m):
            names = []
            for x in m.group(1).split(','):
                x = x.strip()
                if not x:
                    continue
                if ' as ' in x:
                    a, b = [y.strip() for y in x.split(' as ')]
                    names.append(f'{a}: {b}')
                else:
                    names.append(x)
            mod = os.path.splitext(os.path.basename(m.group(2)))[0]
            assert mod in ORDER, mod
            return f'const {{ {", ".join(names)} }} = __m_{mod};'
        code = re.sub(r"import\s*\{([^}]*)\}\s*from\s*'([^']+)';", imp, code, flags=re.S)
        assert 'import ' not in re.sub(r'//.*', '', code) or name == 'app', name
        ret = f'return {{ {", ".join(exports)} }};' if exports else ''
        parts.append(f'// ===== {name}.js =====\nconst __m_{name} = (() => {{\n{code}\n{ret}\n}})();\n')
    return '\n'.join(parts)

html = (SRC / 'index.html').read_text()
js = bundle().replace('</script', '<\\/script')
out = html.replace('/*BUNDLE*/', js)
(ROOT.parent).mkdir(exist_ok=True)
(ROOT.parent / 'index.html').write_text(out)
print('ok', len(out))
