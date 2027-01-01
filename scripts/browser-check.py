import os,time,json,pathlib
from playwright.sync_api import sync_playwright
base=os.environ.get("BASE_URL","http://localhost:3000")
folio="ayaz-browser-"+str(int(time.time()))
evidence=pathlib.Path("evidence");evidence.mkdir(exist_ok=True)
tests=[]
with sync_playwright() as p:
    opts={"headless":True,"args":["--no-sandbox"]}
    if os.environ.get("CHROMIUM"):opts["executable_path"]=os.environ["CHROMIUM"]
    browser=p.chromium.launch(**opts)
    def open_role(role,width=1366,height=900):
        context=browser.new_context(viewport={"width":width,"height":height})
        page=context.new_page();page.goto(f"{base}/?folio={folio}")
        page.get_by_label("Desk").select_option(role)
        page.get_by_label("Access password").fill(os.environ.get(role.upper()+"_PASSWORD",role+"-local"))
        page.get_by_role("button",name="Sign in").click()
        page.get_by_role("link",name="Reading table").wait_for()
        return page
    cu=open_role("curator")
    cu.get_by_role("button",name="Verify arrangement").click()
    cu.get_by_text("Admissible reconstruction",exact=True).wait_for()
    cu.screenshot(path=str(evidence/"ayaz-desktop-reading.png"),full_page=True)
    tests.append("1366px curator reconstruction and private verification")
    cu.get_by_role("link",name="Conservation").click()
    cu.get_by_role("button",name="Open folio").click()
    cu.get_by_role("button",name="Authorise T4").wait_for()
    cu.screenshot(path=str(evidence/"ayaz-planner.png"),full_page=True)
    cu.get_by_role("button",name="Authorise T4").click()
    cu.get_by_role("heading",name="Pending inspection: T4").wait_for()
    ex=open_role("examiner",390,844)
    ex.get_by_role("link",name="Conservation").click()
    ex.get_by_role("button",name="Record yes").wait_for()
    assert ex.evaluate("document.documentElement.scrollWidth<=window.innerWidth"),"Mobile horizontal overflow"
    ex.screenshot(path=str(evidence/"ayaz-examiner-mobile.png"),full_page=True)
    ex.get_by_role("button",name="Record yes").click();ex.get_by_role("button",name="Record yes").wait_for(state="hidden")
    tests.append("390px examiner records pending inspection with no overflow")
    cu.reload();cu.get_by_role("button",name="Authorise T5").click()
    ex.reload();ex.get_by_role("button",name="Record no").click();ex.get_by_role("button",name="Record no").wait_for(state="hidden")
    cu.reload();cu.get_by_role("button",name="Submit for review").click();cu.get_by_text("Review",exact=False).first.wait_for()
    hi=open_role("historian");hi.get_by_role("link",name="Conservation").click();hi.get_by_role("button",name="Publish finding").click()
    hi.get_by_text("Published",exact=False).first.wait_for()
    hi.get_by_role("link",name="Journal").click();hi.get_by_role("heading",name="Archival ledger • v7").wait_for()
    hi.get_by_role("button",name="v2",exact=True).click();hi.get_by_role("heading",name="Archival ledger • v2").wait_for()
    hi.screenshot(path=str(evidence/"ayaz-history.png"),full_page=True)
    hi.get_by_role("button",name="Return to live").click();hi.get_by_role("heading",name="Archival ledger • v7").wait_for()
    hi.screenshot(path=str(evidence/"ayaz-publication.png"),full_page=True)
    tests.append("historian publishes version 7 and pins historical version 2")
    browser.close()
print(json.dumps({"passed":len(tests),"testNames":tests,"folio":folio},indent=2))
