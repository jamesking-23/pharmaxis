import sys, time, subprocess, uno, os
from com.sun.star.beans import PropertyValue
def pv(n, v):
    p = PropertyValue(); p.Name = n; p.Value = v; return p
src, out_docx, out_pdf = [os.path.abspath(a) for a in sys.argv[1:4]]
proc = subprocess.Popen(['soffice', '--headless', '--invisible', '--norestore', '-env:UserInstallation=file:///tmp/lo_uno_profile', '--accept=socket,host=localhost,port=2002;urp;'])
ctx = None
local = uno.getComponentContext()
resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
for i in range(60):
    try:
        ctx = resolver.resolve('uno:socket,host=localhost,port=2002;urp;StarOffice.ComponentContext'); break
    except Exception: time.sleep(1)
desktop = ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', ctx)
doc = desktop.loadComponentFromURL(uno.systemPathToFileUrl(src), '_blank', 0, (pv('Hidden', True),))
doc.getDocumentIndexes().getByIndex(0).update() if doc.getDocumentIndexes().getCount() else None
for i in range(doc.getDocumentIndexes().getCount()): doc.getDocumentIndexes().getByIndex(i).update()
print('indexes', doc.getDocumentIndexes().getCount())
doc.getTextFields().refresh()
doc.refresh()
doc.getTextFields().refresh()
doc.storeToURL(uno.systemPathToFileUrl(out_docx), (pv('FilterName', 'MS Word 2007 XML'),))
doc.storeToURL(uno.systemPathToFileUrl(out_pdf), (pv('FilterName', 'writer_pdf_Export'),))
print('pages', doc.getCurrentController().getPropertyValue('PageCount'))
doc.close(True)
try: desktop.terminate()
except Exception: pass
proc.wait(timeout=30)
