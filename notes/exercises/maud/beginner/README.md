
# Maud — Basic

Learn Maud from zero: the html! macro, escaping, control flow, attributes, and composing functions into real pages like admindash4's. Hint-only throughout — build each tiny template yourself.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Hello, html!](001-hello-html-macro/README.md) | The html! macro turns Rust-like markup syntax into a Markup value. |
| 2 | [Heading Meets Paragraph](002-paragraph-and-heading/README.md) | Sibling elements sit side by side inside one html! block. |
| 3 | [Boxes Inside Boxes](003-nesting-elements/README.md) | Elements nest by placing one element inside another element's braces. |
| 4 | [Your Name Here](004-splice-a-variable/README.md) | A value is spliced into markup with parentheses: (value). |
| 5 | [Maths in a Template](005-splice-an-expression/README.md) | Any Rust expression can be spliced, not just variables: (a + b). |
| 6 | [The Script That Became Text](006-escaping-by-default/README.md) | Maud escapes interpolated strings by default, turning < and > into harmless entities. |
| 7 | [Handle With Gloves: PreEscaped](007-raw-with-preescaped/README.md) | PreEscaped(String) splices its contents raw, with no escaping. |
| 8 | [A Proper Front Door](008-doctype-page-skeleton/README.md) | maud::DOCTYPE spliced at the top produces <!DOCTYPE html>. |
| 9 | [No Closing Invitation](009-void-elements/README.md) | Void elements (br, hr, img, input, meta, link) have no contents block and no closing tag. |
| 10 | [Notes to Future You](010-comments-in-markup/README.md) | Rust comments (// and /* */) work inside html! and never reach the output. |
| 11 | [A Link That Goes Somewhere](011-link-basics/README.md) | Attributes follow the element name: a href="/path" { "label" }. |
| 12 | [Choose Your Own URL](012-dynamic-href/README.md) | Attribute values can be spliced expressions: href=(url). |
| 13 | [A Cat Picture, Responsibly](013-image-with-alt/README.md) | img is a void element taking src and alt attributes. |
| 14 | [Dress It Up With .class](014-class-shorthand/README.md) | A dot after the tag name adds a class: p.intro or div.card. |
| 15 | [Name Tag: #id](015-id-shorthand/README.md) | A hash after the tag name sets the id: div#main. |
| 16 | [Full Name and Nickname](016-classes-and-id-together/README.md) | Class and id shorthands combine: div#main.card.wide. |
| 17 | [The Long Way Round](017-class-attribute-longhand/README.md) | Classes can also be written as a normal class="..." attribute or a spliced expression. |
| 18 | [Maybe an Attribute](018-optional-attribute/README.md) | attr=[Option] renders the attribute only when the Option is Some. |
| 19 | [On or Off, Nothing Between](019-attribute-toggle/README.md) | attr=[bool] or attr[bool] toggles a bare attribute by a boolean condition. |
| 20 | [The Forbidden Button](020-disabled-button-toggle/README.md) | The disabled attribute is toggled from state to make a button inert. |
| 21 | [Logged In or Just Visiting?](021-if-else-login/README.md) | @if / @else inside html! chooses markup by a Rust condition. |
| 22 | [Admins Only, Quietly](022-if-without-else/README.md) | An @if with no @else renders nothing when the condition is false. |
| 23 | [Gold, Silver, Cardboard](023-else-if-chain/README.md) | @else if chains pick the first matching branch. |
| 24 | [A Nickname, If Any](024-if-let-optional-value/README.md) | @if let pattern matches inside a template, e.g. @if let Some(x) = opt. |
| 25 | [One Item Per Duck](025-for-loop-list/README.md) | @for item in collection renders its block once per element. |
| 26 | [Bookmarks on Parade](026-for-loop-structs/README.md) | @for over structs splices fields of each item. |
| 27 | [Nothing Here But Echoes](027-empty-state-in-loop/README.md) | Check collection.is_empty() with @if to render an empty state instead of a list. |
| 28 | [Numbered Contestants](028-loop-with-index/README.md) | enumerate() in a @for gives (index, item) pairs for numbering. |
| 29 | [Traffic Light Templates](029-match-on-status/README.md) | @match expr { patterns } renders a different block per variant. |
| 30 | [Everything Else Goes Here](030-match-with-wildcard/README.md) | A _ wildcard arm in @match catches every unmatched value. |
| 31 | [Do the Maths First](031-let-inside-template/README.md) | @let binds a computed value inside html! for reuse in splices. |
| 32 | [Shelves of Jars](032-nested-loops/README.md) | @for blocks nest: an inner loop renders per outer item. |
| 33 | [A Badge Factory](033-function-returning-markup/README.md) | A plain Rust function returning Markup is a reusable partial. |
| 34 | [Pass the Parcel](034-markup-as-argument/README.md) | Markup can be passed as a function argument and spliced inside the receiver. |
| 35 | [One Shell for Every Page](035-layout-function/README.md) | A layout function takes a title and body Markup and returns the full document skeleton. |
| 36 | [Header, Footer, Middle](036-composing-partials/README.md) | Pages compose by splicing several partial functions inside one html!. |
| 37 | [Too Many Arguments? Struct!](037-props-struct-component/README.md) | A component with many inputs takes a props struct instead of a long parameter list. |
| 38 | [Numbers and Bools Can Talk](038-render-trait-values/README.md) | Maud renders many types directly: numbers, bools, chars, and &str all splice. |
| 39 | [String, &str, Both Fine Here](039-owned-vs-borrowed-strings/README.md) | String, &String, &str, and Cow<str> all splice as escaped text. |
| 40 | [Prove It With a Test](040-render-to-string-test/README.md) | Markup::into_string() (via Render) gives a String you can assert on in tests. |
| 41 | [Shopping List From a Vec](041-unordered-list-from-data/README.md) | A ul built with @for over owned data is the basic list-from-data pattern. |
| 42 | [Podium of Penguins](042-ordered-list-rankings/README.md) | An ol expresses ranking; its items still come from a @for loop. |
| 43 | [Words and Their Meanings](043-definition-list/README.md) | A dl pairs dt terms with dd definitions, looped from key-value data. |
| 44 | [Rows, Columns, No Tears](044-simple-table/README.md) | A table is thead with th cells plus a @for over rows emitting tr/td. |
| 45 | [Users in a Grid](045-table-from-structs/README.md) | Table rows from structs splice one field per td, in column order. |
| 46 | [The Lonely Colspan](046-table-empty-state-row/README.md) | An empty table body can render one tr with a td colspan spanning all columns. |
| 47 | [A Form That Posts](047-basic-form/README.md) | A form element takes method and action attributes; inputs are void elements with name attributes. |
| 48 | [Prefilled and Proud](048-input-with-value/README.md) | An input's current value is its value attribute, spliced from data. |
| 49 | [Labels That Point](049-label-for-input/README.md) | A label's for attribute matches an input's id to associate them. |
| 50 | [Big Text Energy](050-textarea-with-content/README.md) | A textarea's value is its element content, not a value attribute. |
| 51 | [Pick One, Any One](051-select-and-options/README.md) | A select contains option elements; each option has a value attribute and a label. |
| 52 | [Preselected Destiny](052-select-with-selected/README.md) | The selected attribute on an option, toggled by state, marks the current choice. |
| 53 | [Options by the Dozen](053-options-from-data/README.md) | Options generated with @for from data scale a select without hand-writing. |
| 54 | [Tick the Box](054-checkbox-checked-toggle/README.md) | A checkbox input uses the checked attribute toggle to reflect a bool. |
| 55 | [Only One Winner](055-radio-group/README.md) | Radio inputs sharing a name form a group; checked marks the chosen one. |
| 56 | [The Secret Passenger](056-hidden-input/README.md) | A hidden input carries an id or token through a form submit invisibly. |
| 57 | [Remember the Search](057-search-form-with-query/README.md) | A search form re-renders its input with the current query so the text survives the submit. |
| 58 | [Types for Every Occasion](058-password-and-email-inputs/README.md) | The input type attribute (email, password, number, date) changes browser behavior and validation. |
| 59 | [Hints Inside the Box](059-placeholder-and-required/README.md) | placeholder shows ghost text; required is a bare boolean attribute. |
| 60 | [Mistakes, Itemized](060-form-errors-list/README.md) | Validation errors render as a conditional list above a re-shown form. |
| 61 | [A Nav Is Just a List](061-nav-list-of-links/README.md) | Navigation markup is a nav wrapping a ul of anchor items. |
| 62 | [You Are Here](062-active-nav-link/README.md) | A conditional class marks the link matching the current page. |
| 63 | [Breadcrumbs Back Home](063-breadcrumb-trail/README.md) | A breadcrumb is an ordered list of links ending in plain text for the current page. |
| 64 | [Tags as Chips](064-tag-chips-list/README.md) | A tag list renders each tag as a small styled span or link. |
| 65 | [Tiny Face, Big Responsibility](065-avatar-image-component/README.md) | A component function can combine an img with fallback logic in one partial. |
| 66 | [Section, But Only If](066-conditional-empty-section/README.md) | Whole sections are wrapped in @if so empty features vanish from the page. |
| 67 | [Classy and Conditional](067-join-classes-conditionally/README.md) | Compound class strings are built with format! and spliced as one class attribute. |
| 68 | [Quotes Cannot Escape](068-escaping-in-attributes/README.md) | Attribute splices escape quotes, so a value cannot break out of its attribute. |
| 69 | [A Trusted Little Icon](069-preescaped-icon-constant/README.md) | A compile-time constant SVG string is a safe PreEscaped candidate because you wrote it. |
| 70 | [Spot the Vulnerability](070-never-preescape-user-input/README.md) | PreEscaped on user input disables escaping and creates an XSS hole. |
| 71 | [Header, Main, Footer, Article](071-semantic-page-sections/README.md) | Semantic elements (header, main, article, footer, aside) structure a page for readers and tools. |
| 72 | [Dates Machines Can Read](072-time-element-datetime/README.md) | The time element pairs a machine-readable datetime attribute with human text. |
| 73 | [Click to Reveal](073-details-and-summary/README.md) | details/summary give expandable sections with no JavaScript; the open attribute toggles state. |
| 74 | [Picture, Captioned](074-figure-and-caption/README.md) | figure groups an img with a figcaption describing it. |
| 75 | [Buttons Do, Links Go](075-button-vs-link/README.md) | Buttons trigger actions (often in forms); anchors navigate — Maud renders both, semantics are your choice. |
| 76 | [Components All the Way Down](076-nested-component-tree/README.md) | Components call other components: a list component splices an item component per element. |
| 77 | [Folders Within Folders](077-recursive-tree-simple/README.md) | A recursive component renders a node, then calls itself for each child. |
| 78 | [A Tree With Destinations](078-recursive-tree-with-links/README.md) | Recursive tree nodes can be folders (with children) or links (with a url), branched by Option or enum. |
| 79 | [How Deep Are We?](079-tree-with-depth-class/README.md) | Recursive components can pass a depth parameter down to vary rendering. |
| 80 | [Open Sesame, Selectively](080-tree-open-closed-state/README.md) | Tree UI state (which folders are open) is passed down as a set of ids consulted during recursion. |
| 81 | [Assert the Interesting Bit](081-test-contains-fragments/README.md) | Tests can assert rendered output contains a fragment instead of matching the whole string. |
| 82 | [Test That the Bad Input Lost](082-test-escaping-behaviour/README.md) | A security behavior is testable: assert user input renders escaped. |
| 83 | [Both Doors of the @if](083-test-empty-and-full-branches/README.md) | Branching templates need a test per branch: empty and non-empty inputs. |
| 84 | [Mini Project: Profile Card](084-mini-profile-card/README.md) | Mini-project combining image, headings, lists, and conditional badges in one component. |
| 85 | [Mini Project: Board Post Renderer](085-mini-board-post/README.md) | Mini-project rendering one message-board post with metadata, tags, and gated actions. |
| 86 | [Mini Project: Nav Renderer](086-mini-nav-renderer/README.md) | Mini-project rendering a full navigation bar from data with an active item. |
| 87 | [Mini Project: Bookmark Tree Page](087-mini-bookmark-tree-page/README.md) | Mini-project: a full page whose body is the recursive bookmark tree inside the shared layout. |
| 88 | [Page 3 of 9](088-pagination-footer/README.md) | Pagination links are generated from page numbers with the current page de-linked. |
| 89 | [Good News, Briefly](089-flash-message-partial/README.md) | A flash message partial branches on a kind enum to pick styling and icon text. |
| 90 | [You Searched For… Trouble](090-search-results-with-query-echo/README.md) | Search results echo the query (escaped) above a list or an empty state. |
| 91 | [Notes for the JavaScript](091-data-attributes/README.md) | data-* attributes carry ids and flags from server markup to client scripts. |
| 92 | [Buttons That Explain Themselves](092-aria-labels-on-icon-buttons/README.md) | aria-label gives icon-only buttons an accessible name. |
| 93 | [A Little Inline Flair](093-style-attribute-splice/README.md) | The style attribute can be spliced from a computed string for one-off positioning. |
| 94 | [Fragments Without a Shell](094-multiple-roots-fragment/README.md) | A Markup value need not be a full document — fragments splice into htmx-style partial responses. |
| 95 | [Fragments Assemble!](095-combining-fragments-page/README.md) | A page composes by splicing independent fragment functions for each panel. |
| 96 | [Managers See More](096-conditional-section-by-role/README.md) | Role-gated sections render extra controls for managers while others get the read-only view. |
| 97 | [Commas Between Friends](097-list-separators/README.md) | Separator rendering branches on position inside a loop (not-first or not-last). |
| 98 | [Alphabetical Neighborhoods](098-grouped-list-by-letter/README.md) | Pre-grouped data renders as heading-plus-list sections in a nested loop. |
| 99 | [Capstone: The Login Page](099-full-login-page/README.md) | Capstone composition: layout, form partial, error list, and a flash message on one page. |
| 100 | [Capstone: The Board Page](100-full-board-page/README.md) | Final capstone: a whole admindash4-style board page — layout, search form, post list, empty state, and pager. |


