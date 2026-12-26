// Safari's engine in a window nobody sees, for tools/engines.mjs. Reads one JSON list per line and answers each with one line of JSON:
// ["run", "an async function body"], ["pt", "down" | "move" | "up", x, y] (a real mouse, so sound has to be unlocked by it as in Safari), ["shot", file].
// swiftc -O tools/webkit.swift -o out/webkit && out/webkit <address> <width> <height> <file with a script to run before the page's own>
import AppKit
import WebKit
let args = CommandLine.arguments, W = Double(args[2])!, H = Double(args[3])!
final class Runner: NSObject, WKNavigationDelegate {
  let web: WKWebView, window: NSWindow; var held = false, called = true   // called: a page was asked for by a step, not by a link in the page
  override init() {
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.mediaTypesRequiringUserActionForPlayback = .all
    c.userContentController.addUserScript(WKUserScript(source: try! String(contentsOfFile: args[4], encoding: .utf8), injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: W, height: H), configuration: c)
    window = NSWindow(contentRect: NSRect(x: -20000, y: -20000, width: W, height: H), styleMask: [.borderless], backing: .buffered, defer: false)
    super.init(); web.navigationDelegate = self
    let hidden = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")   // keep drawing although nobody sees it
    if web.responds(to: hidden) { typealias F = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(web.method(for: hidden), to: F.self)(web, hidden, false) }
    window.contentView = web; window.orderBack(nil); let u = URL(string: args[1])!
    if u.isFileURL { web.loadFileURL(u, allowingReadAccessTo: u.deletingLastPathComponent()) } else { web.load(URLRequest(url: u)) }
  }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { if called { called = false; answer("ready"); next() } }
  func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { answer(nil, e.localizedDescription); exit(1) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { answer(nil, e.localizedDescription); exit(1) }
  func answer(_ v: Any?, _ wrong: String? = nil) { let d = try! JSONSerialization.data(withJSONObject: wrong.map { ["wrong": $0] } ?? ["value": v ?? NSNull()]); print(String(data: d, encoding: .utf8)!); fflush(stdout) }
  func next() { DispatchQueue.global().async { let line = readLine(); DispatchQueue.main.async { guard let s = line, let a = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [Any] else { exit(0) }; self.step(a) } } }
  func step(_ a: [Any]) {
    switch a[0] as! String {
    case "run": web.callAsyncJavaScript(a[1] as! String, arguments: [:], in: nil, in: .page) { r in switch r { case .success(let v): self.answer(v as? String ?? ""); case .failure(let e): self.answer(nil, (e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription) }; self.next() }
    case "shot": web.takeSnapshot(with: nil) { i, e in
      if let t = i?.tiffRepresentation, let p = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try? p.write(to: URL(fileURLWithPath: a[1] as! String)); self.answer("saved") } else { self.answer(nil, "no picture") }; self.next() }
    case "go": called = true; let u = URL(string: a[1] as! String)!; if u.isFileURL { web.loadFileURL(u, allowingReadAccessTo: u.deletingLastPathComponent()) } else { web.load(URLRequest(url: u)) }   // didFinish answers
    case "first": web.configuration.userContentController.addUserScript(WKUserScript(source: a[1] as! String, injectionTime: .atDocumentStart, forMainFrameOnly: true)); answer("done"); next()
    default:
      let kind = a[1] as! String, p = NSPoint(x: (a[2] as! NSNumber).doubleValue, y: H - (a[3] as! NSNumber).doubleValue)
      let type: NSEvent.EventType = kind == "down" ? .leftMouseDown : kind == "up" ? .leftMouseUp : held ? .leftMouseDragged : .mouseMoved
      let e = NSEvent.mouseEvent(with: type, location: p, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: kind == "up" ? 0 : 1)!
      switch type { case .leftMouseDown: held = true; web.mouseDown(with: e); case .leftMouseUp: held = false; web.mouseUp(with: e); case .leftMouseDragged: web.mouseDragged(with: e); default: web.mouseMoved(with: e) }
      answer("done"); next()
    }
  }
}
let app = NSApplication.shared; app.setActivationPolicy(.accessory); let runner = Runner(); app.run()
