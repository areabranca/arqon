"""Optional release smoke test. Run with Python Playwright and Chromium after build:studio."""
import json
import os
from pathlib import Path
from statistics import median
from playwright.sync_api import sync_playwright

url = Path('studio/dist/Arqon-Studio.html').resolve().as_uri()


def grid(floors, count):
    rooms = '\n'.join(f'room R{i} {{ at ({4*(i%10)} m,{3*(i//10)} m) size (4 m,3 m) }}'
                      for i in range(count))
    levels = '\n'.join(f'floor F{i} {{ height 3 m\n{rooms}\n}}' for i in range(floors))
    return '// @arqon 1\nbuilding Scale {\n' + levels + '\n}'


def ready(page, rooms):
    page.locator('.viewbottom output').filter(has_text=f'✓ {rooms} rooms ·').wait_for()
    return page.evaluate("""async () => {
      const gl = document.querySelector('.stage canvas').getContext('webgl2')
      if (!gl || gl.isContextLost()) throw Error('Missing WebGL2')
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      gl.finish()
      return performance.now()
    }""")


def trial(browser):
    page = browser.new_page(viewport={'width': 1440, 'height': 930})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    timings = {'startup': ready(page, 2)}
    for floors, count in [(4, 25), (20, 50)]:
        src = grid(floors, count)
        start = page.evaluate('performance.now()')
        page.locator('input[accept=".arq"]').first.set_input_files(
            {'name': f'Scale{floors}.arq', 'mimeType': 'text/plain', 'buffer': src.encode()})
        timings[f'open{floors*count}'] = ready(page, floors*count) - start
        assert page.locator('#level option').count() == floors + 1
    start = page.evaluate('performance.now()')
    page.locator('#level').select_option(value='F19')
    timings['isolateFloor'] = ready(page, 50) - start
    page.get_by_role('button', name='Check source', exact=True).click()
    page.get_by_text('Source valid', exact=True).wait_for()
    assert not errors, errors
    page.close()
    return {k: round(v, 1) for k, v in timings.items()}


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader'])
    runs = [trial(browser) for _ in range(3)]
    print(json.dumps({'chromium': browser.version, 'viewport': '1440x930',
                      'scope': 'Local HTML, fresh contexts, status + two frames + WebGL finish, ms',
                      'runs': runs, 'medianMs': {k: median(r[k] for r in runs) for k in runs[0]}},
                     indent=2))
    browser.close()
