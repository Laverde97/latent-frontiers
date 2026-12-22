<%
// Latent Frontiers: Writings table listing.
// Reproduces the markup of Quarto's built-in table listing
// (share/projects/website/listing/listing-table.ejs.md, Quarto 1.9) for the
// fields [image, date, title, reading-time-display], so the page keeps the
// same table, classes and styles. Two additions only:
//  1. The publication whose path matches PINNED_PATH (source .qmd at template
//     time, resolved to .html afterwards) is always the
//     first row, whatever its date; the other rows keep Quarto's sort
//     (`sort: "date desc"` in writings.qmd).
//  2. In that row the date column shows the document's `date-modified`
//     (its original `date` stays untouched in its own metadata).
// Custom templates receive only `items` and `metadataAttrs`, so the cell
// helpers below mirror Quarto's listing utilities.
const PINNED_PATH = /(^|\/)posts\/becas-investigacion-doctoral\/index\.(qmd|html)$/;
const isPinned = (it) => PINNED_PATH.test(String(it.path || ""));
const rows = [...items.filter(isPinned), ...items.filter((it) => !isPinned(it))];

const attr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const span = (cls, v) => `<span class="${cls}">${v || "&nbsp;"}</span>`;
const imageCell = (it) => it.image
  ? span("listing-image", `<img loading='lazy' src="${it.image}"  style="height: 40px;" ${it["image-alt"] ? `alt="${attr(it["image-alt"])}"` : ""}>`)
  : span("listing-image", "&nbsp;");
const dateCell = (it) => span("listing-date", isPinned(it) && it["date-modified"] ? it["date-modified"] : it.date);
const titleCell = (it) => `<a href="${it.path}" class="title listing-title">${it.title || "&nbsp;"}</a>`;
const readingCell = (it) => span("listing-reading-time-display", it["reading-time-display"]);
%>

```{=html}
<table class="quarto-listing-table table">
<thead>
<tr>
<th>
 
</th>
<th>
Fecha
</th>
<th>
Título
</th>
<th>
Tiempo de lectura
</th>
</tr>
</thead>
<tbody class="list">
<% for (const item of rows) { %>

<tr <%= metadataAttrs(item) %>>
```

<td><%= imageCell(item) %></td>
<td><%= dateCell(item) %></td>
<td><%= titleCell(item) %></td>
<td><%= readingCell(item) %></td>

```{=html}

</tr>
<% } %>
</tbody>
</table>
```
