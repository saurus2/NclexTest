import Foundation
import PDFKit
let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1])
guard let doc = PDFDocument(url: url) else { print("ERR open"); exit(1) }
let out = args[2]
var all = ""
var chars = 0
for i in 0..<doc.pageCount {
  let t = doc.page(at: i)?.string ?? ""
  chars += t.count
  all += "\n=== page \(i+1) ===\n" + t
}
try! all.write(toFile: out, atomically: true, encoding: .utf8)
print("pages \(doc.pageCount) chars \(chars)")
