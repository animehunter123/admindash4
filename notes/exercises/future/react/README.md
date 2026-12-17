
# React — Future Extra (Continued)

Ninety more hint-only React exercises: hooks in depth, advanced controlled forms, data-fetching patterns, error boundaries and Suspense, React Router, state-management patterns, Testing Library, accessibility, performance, and rebuilding admindash-style UIs (bookmark trees, kanban boards, live search) as React components.

Hint-only exercises — no solutions are included. Work in learning order.

| # | Exercise | Concept |
|---|----------|---------|
| 1 | [Your First Component (React)](001-first-component/README.md) | A component is a function returning JSX; it must return one root element. |
| 2 | [Props Basics (React)](002-props-basics/README.md) | Props pass data down; components should not mutate them. |
| 3 | [useState: Counter (React)](003-usestate-counter/README.md) | useState returns [value, setter]; calling the setter re-renders. |
| 4 | [Lists and Keys (React)](004-lists-and-keys/README.md) | map() renders lists; key must be a stable unique id, not the index. |
| 5 | [Handling Events (React)](005-events-react/README.md) | React props like onClick/onChange receive synthetic events. |
| 6 | [Controlled Forms (React)](006-controlled-forms/README.md) | Form inputs bound to state are the single source of truth. |
| 7 | [useEffect and Fetch (React)](007-useeffect-fetch/README.md) | Effects run after render; fetch in an effect with a cleanup/ignore flag. |
| 8 | [Conditional Rendering (React)](008-conditional-rendering/README.md) | Ternary and && render different UI per state. |
| 9 | [Lifting State Up (React)](009-lifting-state/README.md) | Shared state lives in the nearest common parent, passed down as props. |
| 10 | [A Custom Hook Intro (React)](010-custom-hook-intro/README.md) | Hooks starting with use can be extracted to reuse stateful logic. |
| 11 | [The Dependency Array Detective](011-useeffect-deps-array/README.md) | useEffect re-runs when any value in its dependency array changes between renders; omitting a used value causes stale closures. |
| 12 | [Cleaning Up the Metronome](012-useeffect-cleanup-timers/README.md) | An effect's returned cleanup function runs before re-runs and on unmount, preventing leaked timers and listeners. |
| 13 | [useRef: Focus the Treasure](013-useref-dom-focus/README.md) | useRef gives a mutable ref object; attaching it to a DOM element exposes that node via ref.current after render. |
| 14 | [The Ref That Never Re-renders](014-useref-mutable-counter/README.md) | Changing ref.current does not trigger a render, making refs right for values you must remember but not display reactively. |
| 15 | [useMemo: Filter Once, Not Always](015-usememo-expensive-filter/README.md) | useMemo caches a computed value and recomputes only when its dependencies change. |
| 16 | [useCallback and the Polite Child](016-usecallback-stable-handler/README.md) | useCallback returns a stable function identity across renders until its deps change, which matters when passed to memoized children. |
| 17 | [useReducer: The Vending Machine](017-usereducer-counter-machine/README.md) | useReducer centralizes state transitions in a reducer (state, action) => newState, dispatched by action objects. |
| 18 | [Reducer-Powered Todo Tower](018-usereducer-todo-list/README.md) | List state (add/toggle/remove) fits a reducer where each action transforms the array immutably. |
| 19 | [useContext: Theme Without Drilling](019-usecontext-theme/README.md) | createContext + Provider publish a value to the whole subtree; useContext reads it without prop threading. |
| 20 | [Auth Context and the Gate](020-usecontext-auth-gate/README.md) | An auth context holding user + login/logout lets any component gate UI on session state. |
| 21 | [useFetch: One Hook to Load Them](021-custom-hook-usefetch/README.md) | A custom hook encapsulating fetch returns { data, loading, error } and handles the ignore-flag race cleanup. |
| 22 | [useDebounce for the Search Box](022-custom-hook-usedebounce/README.md) | A debounce hook delays a rapidly changing value until it settles, using an effect timeout cleaned up on each change. |
| 23 | [useLocalStorage: State That Survives](023-custom-hook-uselocalstorage/README.md) | A hook syncing state with localStorage initializes lazily from storage and writes through on every change. |
| 24 | [useId: Labels Without Collisions](024-useid-accessible-labels/README.md) | useId generates a unique, stable id per component instance, safe for htmlFor/aria attributes (not for list keys). |
| 25 | [One Object to Hold the Form](025-forms-multi-field-object/README.md) | A single state object plus one generic change handler (keyed by input name) scales forms beyond a state-per-field. |
| 26 | [Validation with Touched Fields](026-forms-validation-touched/README.md) | Per-field error state shown only after the field is 'touched' (blurred) or submit is attempted keeps forms friendly. |
| 27 | [Checkboxes, Radios and Selects](027-forms-checkbox-radio-select/README.md) | Checkboxes bind to checked (boolean or array membership), radios to a shared value, selects to value — each with its own change semantics. |
| 28 | [The Ever-Growing Guest List](028-forms-dynamic-field-list/README.md) | Dynamic form rows are a state array of field objects with stable ids; add/remove/edit operations map over it. |
| 29 | [Files Are Uncontrolled, Deal With It](029-forms-uncontrolled-file-ref/README.md) | File inputs cannot be controlled (value is read-only for security); read files from the event or a ref at submit time. |
| 30 | [Submit, Succeed, Reset](030-forms-submit-reset-flow/README.md) | A form lifecycle (editing -> submitting -> success) is a small status state machine; reset restores initial values after success. |
| 31 | [Loading, Error, Data: The Trio](031-fetch-loading-error-states/README.md) | Async UI needs three explicit states; a fetch effect sets loading, then data or error, keyed by its inputs. |
| 32 | [AbortController to the Rescue](032-fetch-abort-controller/README.md) | Passing an AbortController's signal to fetch and aborting in cleanup cancels stale requests cleanly. |
| 33 | [Optimistic: Show It Before It Lands](033-fetch-post-optimistic/README.md) | Optimistic updates mutate local state immediately, then reconcile or roll back when the server answers. |
| 34 | [Polling the Scoreboard](034-fetch-polling-interval/README.md) | Polling = fetch on an interval inside an effect, with cleanup and a pause when the tab or toggle says so. |
| 35 | [Load More, Properly](035-fetch-pagination-pattern/README.md) | Paginated fetching appends pages to accumulated state, tracking page and hasMore from the response. |
| 36 | [Your First Error Boundary](036-error-boundary-class/README.md) | Error boundaries are class components using getDerivedStateFromError and componentDidCatch to render fallback UI when children throw during render. |
| 37 | [Resetting the Boundary](037-error-boundary-reset/README.md) | A boundary recovers by clearing its error state, typically keyed by a resetKeys prop or an explicit retry that remounts children. |
| 38 | [Many Small Fire Doors](038-error-boundary-granular/README.md) | Placing boundaries around independent regions limits a crash's blast radius to that region. |
| 39 | [React.lazy and the Late Chart](039-suspense-lazy-component/README.md) | React.lazy + Suspense code-splits a component, showing fallback UI until its chunk loads. |
| 40 | [Suspense Boundaries, Plural](040-suspense-multiple-boundaries/README.md) | Separate Suspense boundaries let independent regions load at their own pace instead of blocking each other. |
| 41 | [Routes: Pages Without Reloads](041-router-basics-routes/README.md) | React Router's BrowserRouter + Routes/Route map URL paths to elements, enabling SPA navigation. |
| 42 | [URL Params: One Page, Many Bookmarks](042-router-params-detail/README.md) | Route params (:id) are read with useParams, letting one detail component serve every item. |
| 43 | [Search Params as State](043-router-search-params/README.md) | useSearchParams reads/writes the query string as state, making searches shareable and bookmarkable via URL. |
| 44 | [NavLink Knows Where You Are](044-router-navlink-active/README.md) | NavLink adds active styling via its isActive render prop/className function, matching the current URL. |
| 45 | [Nested Routes and the Outlet](045-router-nested-outlet/README.md) | Child routes render into the parent route's <Outlet/>, sharing layout while swapping inner content. |
| 46 | [Protected Routes and Redirects](046-router-protected-navigate/README.md) | A guard component renders <Navigate to='/login'> when unauthenticated, remembering the intended destination in location state. |
| 47 | [useNavigate and the 404 Catch-All](047-router-programmatic-404/README.md) | useNavigate navigates imperatively (after form submits etc.); a path='*' route catches unknown URLs. |
| 48 | [The Context + Reducer Store](048-state-context-reducer-store/README.md) | Combining useReducer with context builds a tiny app-wide store: one dispatch, many readers. |
| 49 | [Derived State: Don't Store What You Can Compute](049-state-derived-not-stored/README.md) | Values computable from existing state/props (filtered lists, totals, counts) should be computed in render, not duplicated into state. |
| 50 | [Colocate It or Drill It?](050-state-colocation-drilling/README.md) | State should live as low as possible (colocation); lifting/context is for state genuinely shared across distant subtrees. |
| 51 | [Undo with a History Stack](051-state-undo-history/README.md) | Undo is state shaped as { past: [], present, future: [] }; actions push present onto past and clear future. |
| 52 | [The Multi-Step Wizard](052-state-wizard-multistep/README.md) | Wizard state = current step index + one accumulated values object; steps render conditionally and validate before advancing. |
| 53 | [Testing Library: Render and Ask](053-testing-render-queries/README.md) | render() mounts a component in tests; screen queries (getByRole/getByText) find elements the way users perceive them. |
| 54 | [userEvent: Typing Like a Human](054-testing-userevent-forms/README.md) | userEvent simulates realistic interaction sequences (typing, clicking) including focus, unlike fireEvent's raw dispatch. |
| 55 | [findBy: Waiting for Async UI](055-testing-async-findby/README.md) | findBy* queries return promises that wait for async content, replacing manual sleeps in tests of fetching components. |
| 56 | [Mocking fetch Without Tears](056-testing-mock-fetch/README.md) | vi.stubGlobal/mock replaces fetch in tests so components run against scripted responses, including failures. |
| 57 | [Testing Routes with MemoryRouter](057-testing-router-memory/README.md) | MemoryRouter controls the initial URL in tests, letting you render a route directly without a browser history. |
| 58 | [renderHook: Testing useDebounce](058-testing-custom-hook/README.md) | renderHook from Testing Library runs a hook in a test component; act() advances timers/state updates safely. |
| 59 | [Every Input Gets a Label](059-a11y-labels-every-input/README.md) | Inputs need programmatic labels (label htmlFor or aria-label) so screen readers announce their purpose. |
| 60 | [aria-expanded: Say What the Button Does](060-a11y-aria-expanded-disclosure/README.md) | Disclosure buttons expose state via aria-expanded and control their region via aria-controls; the region's hidden state must match. |
| 61 | [Focus Goes Into the Modal](061-a11y-focus-modal-trap/README.md) | Opening a dialog should move focus inside it, Escape should close it, and closing should return focus to the opener. |
| 62 | [aria-live: Toasts That Speak](062-a11y-live-region-toast/README.md) | aria-live regions announce dynamic updates (polite/assertive) to screen readers without moving focus. |
| 63 | [Keyboard Through the Tree](063-a11y-keyboard-tree-nav/README.md) | Interactive trees need roving focus/arrow-key support and visible focus styles; every action must be reachable without a mouse. |
| 64 | [React.memo the Row, Save the List](064-perf-react-memo-list/README.md) | React.memo skips re-rendering a component when its props are shallowly unchanged — powerful for long lists, useless with unstable props. |
| 65 | [Virtualizing the Thousand Rows](065-perf-virtualization-window/README.md) | Windowing renders only visible rows (plus overscan) inside a fixed-height scroll container, keeping DOM size constant. |
| 66 | [Splitting Routes, Not Hairs](066-perf-code-split-routes/README.md) | Lazy-loading route components splits the bundle per page, so the board's code is not downloaded on the home page. |
| 67 | [Profiler: Find the Expensive One](067-perf-profiler-bottleneck/README.md) | React DevTools Profiler (and the <Profiler> API) measures commit durations and per-component render counts to locate waste. |
| 68 | [useTransition: Keep Typing Smooth](068-perf-usetransition-search/README.md) | useTransition marks a state update as non-urgent, letting React keep urgent updates (the input) responsive while the expensive render lags behind. |
| 69 | [useDeferredValue for the Chart](069-perf-deferred-value/README.md) | useDeferredValue lags a value behind urgent renders, so expensive children render with a slightly stale value instead of blocking input. |
| 70 | [The Recursive Bookmark Tree](070-admindash-bookmark-tree-component/README.md) | A tree renders via a component that renders itself for children — recursion in JSX mirrors recursion in the data. |
| 71 | [Expanding the Tree, Remembering State](071-admindash-tree-expand-collapse/README.md) | Expansion state lives as a Set of open folder ids held above the recursive renderer, passed down as props. |
| 72 | [Filtering the Tree Keeps Ancestors](072-admindash-tree-filter-search/README.md) | Tree search keeps a node if it matches OR any descendant matches, auto-expanding the path to every hit. |
| 73 | [Kanban Columns and Cards](073-admindash-kanban-board-component/README.md) | A board renders columns from nested state (board -> columns -> cards), each level a component receiving its slice plus callbacks. |
| 74 | [Dragging Cards Between Columns](074-admindash-kanban-drag-state/README.md) | HTML5 drag events (dragStart/over/drop) plus state updates implement card moves; the drop computes source and target from data, not DOM scraping. |
| 75 | [Search Box with Live Results](075-admindash-search-box-results/README.md) | A search UI combines controlled input, debounced query, scored/filtered results and keyboard selection state. |
| 76 | [The Navbar, React Edition](076-admindash-navbar-component/README.md) | A navbar composes NavLink active states, a login-aware user chip and hover-revealed action icons, mirroring admindash's chrome. |
| 77 | [Confirm Modal Meets Undo Toast](077-admindash-confirm-modal-undo-toast/README.md) | Destructive actions pair a pre-action confirm modal with a post-action undo toast whose Undo may itself need confirmation for big operations. |
| 78 | [ButtonBoard Tiles in React](078-admindash-button-board-grid/README.md) | A button board is a grid rendering of the same tree data: folders become groups of tiles, links become buttons, one data source feeding two views. |
| 79 | [The Node Editor Dialog](079-admindash-editor-form/README.md) | An edit dialog is a controlled form initialized from the selected item, validating, then lifting the saved result up via callback. |
| 80 | [Board with Paging, React Style](080-admindash-pagination-board/README.md) | Client paging slices derived data by page state; changing the filter resets to page one — a derived-state discipline test. |
| 81 | [The Whole Form in a Reducer](081-forms-reducer-complex/README.md) | Complex forms centralize values, touched and submit status in one reducer, making every transition explicit and testable. |
| 82 | [A Tiny Cache in a Ref](082-fetch-cache-simple-map/README.md) | Caching fetched data by key in a ref/Map avoids refetching on revisit while staying inside one component tree. |
| 83 | [Suspense + Boundary: The Full Page](083-suspense-error-combo-page/README.md) | Production data pages wrap lazy/async regions in BOTH an error boundary (failure) and Suspense (pending), each with distinct fallback UI. |
| 84 | [Testing That the Boundary Catches](084-testing-error-boundary/README.md) | Boundary tests render a throwing child, assert fallback UI, and silence the expected console.error noise deliberately. |
| 85 | [Landmarks and Headings That Outline](085-a11y-semantic-landmarks/README.md) | header/nav/main/footer landmarks plus a logical heading hierarchy let assistive tech (and tests) navigate by structure. |
| 86 | [Server State Is Not Client State](086-state-server-vs-client/README.md) | Server data (cached, refetched, shared) and client UI state (open panels, drafts) have different lifecycles and should live in different places. |
| 87 | [When It Is Not an Effect](087-hooks-effect-event-pattern/README.md) | Logic responding to a user action belongs in the event handler, not in an effect watching state — effects are for synchronizing with external systems. |
| 88 | [The Inline Style Object Trap](088-perf-avoid-inline-object-props/README.md) | Inline object/array literals create new identities every render, silently defeating memo on every child that receives them. |
| 89 | [Scroll Restoration, DIY](089-router-scroll-restoration/README.md) | SPAs must manage scroll themselves: new pages start at top; back navigation should restore the previous position. |
| 90 | [Tests That Enforce Accessibility](090-testing-accessibility-queries/README.md) | Writing tests that query ONLY by role/label forces the markup to be accessible — the test suite becomes an a11y lint with teeth. |
| 91 | [Manage: Sections On and Off](091-admindash-manage-sections-toggle/README.md) | A settings page edits site config via controlled checkboxes whose state lifts to a config object saved as a whole. |
| 92 | [The Tag Editor Component](092-admindash-tag-editor/README.md) | Renaming a tag is an operation over derived data: collect distinct tags from all nodes, edit centrally, apply back across the tree immutably. |
| 93 | [Reordering the Tree by Drag](093-admindash-drag-tree-reorder/README.md) | List reorder = remove the dragged item and insert it at the drop index in one immutable update, with a visual insertion indicator driven by drag state. |
| 94 | [Theme Picker with Context and Storage](094-admindash-theme-picker/README.md) | Combining context, useLocalStorage and a data attribute on the root element implements a persistent theme system. |
| 95 | [Login Modal: Backslash and All](095-admindash-login-modal-flow/README.md) | A modal login form composes controlled inputs, focus management, submit lifecycle and context-based session state. |
| 96 | [Widget Launcher Grid](096-admindash-widget-launcher/README.md) | A launcher renders a filtered, ordered collection where visibility rules (login-only widgets) are data-driven filters over one list. |
| 97 | [CopyPasta: Click-to-Copy Snippets](097-admindash-copy-pasta-snippets/README.md) | A snippet board pairs clipboard writes (navigator.clipboard) with per-item transient 'Copied!' feedback state. |
| 98 | [Import Preview: Diff Before You Commit](098-admindash-import-preview/README.md) | A safe import parses input into a preview model (adds/updates/skips), renders the diff, and only mutates state on explicit confirm. |
| 99 | [Assembling the admindash Shell](099-admindash-full-shell/README.md) | A real app shell composes router, providers and layout so every page inherits nav, auth and theme without re-wiring. |
| 100 | [Capstone: admindash in React](100-capstone-react-admindash/README.md) | A capstone composes state architecture, routing, data patterns and accessibility into one coherent small application. |


