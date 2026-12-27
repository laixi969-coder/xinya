import Foundation
import AppKit
import PDFKit
import Vision

let file = URL(fileURLWithPath:CommandLine.arguments[1])
let kind = CommandLine.arguments[2]
func scan(_ image: NSImage?) -> String {
    guard let image = image, let cg = image.cgImage(forProposedRect:nil, context:nil, hints:nil) else {return ""}
    let r = VNRecognizeTextRequest()
    r.recognitionLevel = .accurate
    r.usesLanguageCorrection = true
    r.recognitionLanguages = ["zh-Hans","en-US","ja-JP","ko-KR"]
    let handler = VNImageRequestHandler(cgImage:cg)
    do { try handler.perform([r]) } catch { return "" }
    return (r.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator:"\n")
}
var rows = [[String:Any]]()
var total = 1
var scans = 0
var count = 0
if kind == "pdf" {
    if let doc = PDFDocument(url:file), !doc.isLocked {
        total = doc.pageCount
        for i in 0..<min(doc.pageCount,120) {
            if count > 300000 { break }
            autoreleasepool {
                guard let page = doc.page(at:i) else {return}
                var s = (page.string ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                let ocr = s.count < 20
                if ocr {
                    if scans >= 45 {return}
                    scans += 1
                    s = scan(page.thumbnail(of:NSSize(width:1800,height:1800),for:.mediaBox))
                }
                if !s.isEmpty { rows.append(["page":i+1,"ocr":ocr,"text": String(s.prefix(18000))]); count += s.count }
            }
        }
    }
} else {
    let s = scan(NSImage(contentsOf:file))
    if !s.isEmpty { rows.append(["page":1,"ocr":true,"text":String(s.prefix(18000))]) }
}
if let data = try? JSONSerialization.data(withJSONObject:["pages":rows,"total":total],options:[]) {
    FileHandle.standardOutput.write(data)
}
