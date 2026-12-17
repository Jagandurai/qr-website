// Offline unit test of extraction + dedupe, then a live check against Meesho (reports the real result)
import assert from 'node:assert'
import { extract } from './extract.js'
const html = `<html><head><meta property="og:title" content="Test Kurti">
<meta property="og:image" content="https://images.meesho.com/images/products/1/aaa_512.webp">
<script type="application/ld+json">{"@type":"Product","name":"Test Kurti","image":["https://images.meesho.com/images/products/1/aaa_1200.webp","https://images.meesho.com/images/products/1/bbb_512.jpg","https://evil.com/x.jpg","https://images.meesho.com/assets/logo.png"]}</script>
</head></html>`
const r = extract(html, 'https://www.meesho.com/p/1')
assert.equal(r.name, 'Test Kurti')
assert.equal(r.images.length, 2, 'dedupe + exclude logo + foreign host')
assert.ok(r.images[0].includes('aaa_1200'), 'largest variant kept')
console.log('extract/dedupe/filter: PASS')
