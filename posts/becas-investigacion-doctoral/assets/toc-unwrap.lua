-- Keep headings of styled containers in the table of contents.
-- Pandoc leaves headings nested inside a Div out of the TOC. For Divs with class
-- "scholarship-article" or "atlas", this filter unwraps the Div: blocks before the first
-- heading stay in a Div with the same class, and every heading receives the class, which
-- Pandoc moves to the <section> it creates (section-divs). The CSS stays scoped and the
-- visible text is unchanged.
local WRAPPERS = { ["scholarship-article"] = true, ["atlas"] = true }

local function wrapper_class(div)
  for _, c in ipairs(div.classes) do
    if WRAPPERS[c] then return c end
  end
end

function Div(div)
  local cls = wrapper_class(div)
  if not cls then return nil end
  local out, lead = {}, {}
  local seen_header = false
  for _, b in ipairs(div.content) do
    if b.t == "Header" then
      if not seen_header and #lead > 0 then
        table.insert(out, pandoc.Div(lead, pandoc.Attr(div.identifier, div.classes, div.attributes)))
      end
      seen_header = true
      b.classes:insert(cls)
      table.insert(out, b)
    elseif seen_header then
      table.insert(out, b)
    else
      table.insert(lead, b)
    end
  end
  if not seen_header then return nil end
  return out
end
