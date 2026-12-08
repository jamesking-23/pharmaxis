import type { HelpTour } from "./types";

/**
 * Guided tours on the real screens. A tour only points at controls and explains them: it never fills in,
 * saves, sells or posts anything.
 *
 * Web targets: `data-tour` value, or `field:<label>` (a form field by its visible label), `section:<title>`
 * (a card by its heading), `button:<text>` (a button or link by its text), `aria:<label>` (by aria-label).
 * Android steps name the screen they describe; the guide opens it and stays on top while the user looks.
 */
export const HELP_TOURS: HelpTour[] = [
  // ───────────────────────────── web
  {
    id: "web-find-your-way", title: "Find your way around", module: "getting-started", platform: "web", route: "/dashboard", article: "3.1",
    steps: [
      { title: "Welcome to PharmAxis", body: "This short tour points out the parts of the screen you will use every day. Nothing is changed while it runs." },
      { target: "nav", title: "Main menu", body: "Every module you are allowed to use is listed here. Items you have no permission for are hidden, not just disabled." },
      { target: "org-switcher", title: "Pharmacy", body: "If you belong to more than one pharmacy, switch between them here. You can also create or join another pharmacy." },
      { target: "branch-switcher", title: "Branch", body: "Pages show the branch chosen here. Owners and staff with access to all branches can choose “All branches”." },
      { target: "global-search", title: "Search everything", body: "Find products, customers and receipts from any page. Press Ctrl K (⌘ K on a Mac) to jump here." },
      { target: "alerts", title: "Notifications", body: "Expiring stock, low stock and work waiting for approval appear here, with a count." },
      { target: "help-button", title: "Help on every page", body: "Opens help for the page you are on, search, guided tours and problem reporting." },
    ],
  },
  {
    id: "web-make-a-sale", title: "Make a sale at the till", module: "pos", platform: "web", route: "/pos", article: "9.3", needs: ["sales.create"],
    steps: [
      { title: "The point of sale", body: "This tour shows where things are on the till. It does not add items or take payment." },
      { target: "pos-session", title: "Cash session", body: "Each cashier sells inside their own cash session. Open it at the start of your shift and count the opening float." },
      { target: "pos-search", title: "Find the product", body: "Scan the barcode or type part of the name, generic name or code. Press Enter to add the first match. The batch that expires first is used automatically." },
      { target: "pos-customer", title: "Customer", body: "Optional for most sales. Needed for credit sales and for dispensing against a prescription (F4)." },
      { target: "pos-cart", title: "The cart", body: "Change quantities here. Sellers with permission can agree a lower price or give a discount, within the limits set by the owner." },
      { target: "pos-hold", title: "Hold a sale", body: "Park the sale to serve another customer, then resume it from Held at the top (F8)." },
      { target: "pos-pay", title: "Take payment", body: "Opens the payment window: cash, mobile money, card or credit, or a split. The sale is completed only when you confirm the payment there." },
      { target: "pos-sync", title: "Online and sync", body: "Shows whether this terminal is online and if any offline sales are waiting to be sent." },
    ],
  },
  {
    id: "web-create-purchase-order", title: "Create a purchase order", module: "purchasing", platform: "web", route: "/purchasing/orders/new", article: "7.3", needs: ["purchasing.create_po"],
    steps: [
      { title: "Ordering from a supplier", body: "A purchase order lists what you want from one supplier for one branch. This tour explains each part; nothing is saved unless you press a save button yourself." },
      { target: "field:Supplier", title: "1. Supplier", body: "Choose who you are ordering from. Add new suppliers under Purchasing → Suppliers." },
      { target: "field:Deliver to branch", title: "2. Branch", body: "The branch that will receive the goods." },
      { target: "field:Expected delivery", title: "3. Expected delivery", body: "Optional. Helps you follow up late deliveries." },
      { target: "field:Add product", title: "4. Add products", body: "Search or scan each product. Each one becomes a line below." },
      { target: "section:Order lines", title: "5. Quantities and costs", body: "Quantities are in base units (tablets, bottles…). Costs here are estimates; the real cost is captured when goods are received." },
      { target: "field:Notes to supplier / approver", title: "6. Notes", body: "Anything the supplier or the approver should know." },
      { target: "button:Submit for approval", title: "7. Save or submit", body: "Save draft keeps it for later. Submit for approval sends it to someone with approval rights. After approval, receive the goods against it." },
    ],
  },
  {
    id: "web-receive-goods", title: "Receive a delivery", module: "purchasing", platform: "web", route: "/purchasing/receipts/new", article: "7.5", needs: ["inventory.receive"],
    steps: [
      { title: "Goods received", body: "Record what actually arrived. Receiving from an approved purchase order fills in the lines for you (open the order and choose Receive)." },
      { target: "field:Supplier", title: "Supplier", body: "Who delivered the goods." },
      { target: "field:Receiving branch", title: "Branch", body: "The branch whose stock will increase." },
      { target: "field:Supplier invoice / delivery note no.", title: "Invoice or delivery note", body: "The supplier's document number, so the payable can be matched later." },
      { target: "field:Add product", title: "Products", body: "Add each product delivered, with the batch number, expiry date, quantity and actual unit cost printed on the invoice." },
      { target: "button:Post receipt", title: "Post", body: "Posting adds the stock and records what you owe the supplier. Check batch numbers and expiry dates first: a posted receipt cannot be edited." },
    ],
  },
  {
    id: "web-add-product", title: "Add a product", module: "products", platform: "web", route: "/inventory/products/new", article: "5.3", needs: ["products.manage"],
    steps: [
      { title: "A new product", body: "A correct product record — pack sizes, prices and classification — keeps purchasing, selling and reports accurate. Fields marked * are required." },
      { target: "section:Identification", title: "Identification", body: "The name staff search for (include strength and form), the type, a category and the barcode. Leave the code blank to get the next one automatically." },
      { target: "field:Category", title: "Category", body: "Every product needs a category. Choose “+ New category…” to create one without leaving the form." },
      { target: "section:How is it sold?", title: "How is it sold?", body: "Choose the form (tablets, bottles…) and how many are in a strip and a box. PharmAxis works out pack prices and conversions at the till." },
      { target: "section:Stock control", title: "Stock control", body: "The lowest selling price staff may agree, and the reorder level that makes the product show as low stock." },
      { target: "section:Dispensing controls", title: "Dispensing controls", body: "Prescription-only and controlled products need a verified prescription at the till when that policy is on." },
      { target: "section:Stock being added", title: "Opening stock", body: "Optional: what you are putting on the shelf now, with batch and expiry. Leave it empty to add stock later by receiving goods." },
    ],
  },
  {
    id: "web-add-staff", title: "Add a staff member", module: "staff", platform: "web", route: "/staff", article: "16.1", needs: ["staff.manage"],
    steps: [
      { title: "Staff and permissions", body: "Each person signs in with their own login, so every sale and change is recorded against them." },
      { target: "button:Add staff", title: "Add staff", body: "Creates a staff login with a 6-digit PIN for people without their own email. Choose their role and branch." },
      { target: "button:Invite by email", title: "Invite by email", body: "For people with their own email address: they receive an invitation and set their own password." },
      { target: "staff-list", title: "Your team", body: "Change someone's roles, reset a PIN, set a photo or suspend access from their row." },
    ],
  },
  {
    id: "web-report-problem", title: "Report a problem", module: "support", platform: "web", route: "/help/report", article: "23.1",
    steps: [
      { title: "Reporting a problem", body: "A clear report gets a faster answer. This tour walks through the form; nothing is sent until you review it and press Send." },
      { target: "report-category", title: "What kind of problem", body: "Choose the closest match and the part of PharmAxis it happened in." },
      { target: "report-details", title: "What happened", body: "Say what you were trying to do, what you expected and what happened instead. Do not include passwords, PINs or patient details." },
      { target: "report-attachment", title: "Screenshot", body: "Optional. A screenshot of the message often explains the problem best." },
      { target: "report-next", title: "Review before sending", body: "Next shows exactly what will be sent, including the technical details, so you can remove anything before sending." },
    ],
  },
  // ───────────────────────────── Android
  {
    id: "android-make-a-sale", title: "Sell on Android", module: "pos", platform: "android", route: "/pos", article: "13.4", needs: ["sales.create"],
    steps: [
      { screen: "/pos", title: "The Sell tab", body: "The cash session number appears at the top right. If no session is open, open one with the opening float." },
      { screen: "/pos", title: "Add products", body: "Search by name or barcode, or tap the scan icon. Tap + to add a product; products marked Rx ask for the verified prescription." },
      { screen: "/pos", title: "Charge", body: "Review the cart and tap Charge. Choose the payment method(s), split amounts if needed, and enter the cash received or the transaction reference." },
      { screen: "/pos", title: "Confirm", body: "The sale is completed only when you tap Confirm payment. The Sale complete screen then offers Print receipt and Share receipt." },
      { screen: "/sales", title: "Find the sale later", body: "Completed sales are listed under Others → Sales history, where refunds and reversals are made." },
    ],
  },
  {
    id: "android-add-product", title: "Add a product on Android", module: "products", platform: "android", route: "/product/new", article: "13.5", needs: ["products.manage"],
    steps: [
      { screen: "/product/new", title: "Identify the product", body: "Enter the product name, type and category, and scan or type the barcode. Fields marked * are required; tap ⓘ for an explanation." },
      { screen: "/product/new", title: "Packs and prices", body: "Choose the base unit and how many are in a strip and a box, then the selling price per base unit. Strip and box prices are optional." },
      { screen: "/product/new", title: "Save product", body: "Tap Save product. Add stock by receiving goods, or by importing your stock list from Inventory → Import." },
    ],
  },
  {
    id: "android-check-expiry", title: "Check expiring stock", module: "inventory", platform: "android", route: "/alerts", article: "13.5", needs: ["inventory.view"],
    steps: [
      { screen: "/alerts", title: "Expiry & stock alerts", body: "Batches that have expired or are close to expiry, and products at or below their reorder level, are listed here." },
      { screen: "/alerts", title: "Act on them", body: "Sell short-dated stock first or arrange a return. Quarantine, recall and disposal of batches are done on the web app." },
    ],
  },
  {
    id: "android-report-problem", title: "Report a problem from Android", module: "support", platform: "android", route: "/help/report", article: "23.1",
    steps: [
      { screen: "/help/report", title: "Describe the problem", body: "Choose the kind of problem and where it happened, then say what you expected and what happened." },
      { screen: "/help/report", title: "Review and send", body: "Next shows everything that will be sent, including the app version and device. Tick the consent box and send to get a reference number." },
    ],
  },
];

export const helpTour = (id: string | null | undefined) => HELP_TOURS.find((t) => t.id === id);
