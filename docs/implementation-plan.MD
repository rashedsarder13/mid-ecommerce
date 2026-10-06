Build a polished, mobile-first ecommerce website for **WEAVER’S — The Artist of Yarn**, a brand selling yarn products. Use the attached logo throughout the storefront and admin panel.

**Current phase:** Build the complete frontend with realistic placeholder data. Backend APIs will be provided later. Structure the application so mock data can be replaced with real API calls without rewriting UI components.

### 1. Brand and visual direction

- Primary color: **#600C01**, supported by white and black.
- Preserve the attached logo’s proportions and readability. Do not redraw or distort it.
- Create a modern, warm, premium appearance suited to yarn and crafting products.
- Choose a readable font with a consistent typography scale.
- Maintain consistent spacing, margins, padding, border radii, and subtle shadows.
- Use restrained hover effects, scroll reveals, subtle background animation, and soft border highlights where appropriate.
- Keep animations lightweight, respect reduced-motion preferences, and avoid distracting from shopping.
- Prioritize clear product photography, visible prices, and prominent purchase actions.

The shopping experience should be understandable to customers with limited reading or technical skills. Use familiar icons accompanied by short labels, large touch targets, clear feedback, and simple navigation.

### 2. Public storefront

Customers must be able to browse, save products, add items to their cart, and check out **without logging in or registering**.

**Top header**

- Phone number with a clickable call link.
- Currency selector, with BDT as the default.
- If additional currencies are demonstrated, use clearly defined mock exchange rates. Checkout totals and delivery charges remain in BDT.

**Main navigation**

- Brand logo.
- Home.
- Products.
- Categories dropdown showing top-level categories only, without subcategories.
- Three featured category links.
- Global product search.
- Wishlist icon with saved-item count.
- Cart icon with item count.

Populate categories and featured links from the mock data layer so they can later come from APIs. Adapt navigation gracefully for small screens.

**Homepage**

- Hero slider with yarn-related imagery, concise promotional copy, and clear calls to action.
- Featured category cards.
- Product sections grouped by category.
- Product cards showing an image, name, price, available discount, wishlist action, and an appropriate purchase action.
- Products with required variants should prompt customers to select a variant before adding to the cart.
- Relevant trust information, such as cash on delivery and delivery coverage, using editable placeholder content.

**Product and category listings**

- All-products page and individual category pages.
- Search, category filtering, sorting, and pagination or “Load more.”
- Clear loading, empty, and error states.
- Search should match relevant product fields, including name and category.

**Footer**

- Logo and brand tagline.
- Contact email, phone number, and address.
- Useful navigation and customer-service columns.
- Links to shipping, returns, privacy, and terms pages with clearly marked placeholder content.



### 3. Product details

Include:

- A large main preview image.
- Selectable image thumbnails, supporting multiple product images.
- Product name, price, availability, and relevant yarn specifications.
- Selectable variants, such as color or weight, based on product data.
- Clear selected and unavailable variant states.
- Quantity control.
- Add to Cart.
- Buy Now, which adds the selected product and variant to the cart and proceeds to checkout.
- Wishlist toggle.
- Product description and specifications.
- A similar-products slider.

Selecting a variant should update its image, price, and availability when those values differ. Prevent purchases of unavailable products or variants.

### 4. Wishlist and cart

**Wishlist**

- Save products in local storage.
- Provide a dedicated wishlist page.
- Support removing items and opening a product to select variants or purchase.
- Preserve saved items after refreshing the page.

**Cart**

- Persist the cart in local storage.
- Treat different variants as separate cart items.
- Show product image, name, selected variant, unit price, quantity, and line total.
- Support quantity changes and item removal.
- Show subtotal and a prominent checkout action.
- Include a helpful empty-cart state.
- Keep cart counts and totals synchronized across the application.



### 5. Guest checkout

Use a simple checkout layout with:

**Customer information**

- Full name.
- Phone number.
- District selector containing all **64 districts of Bangladesh**, with search.
- Complete shipping address, including city or area.
- Optional order remarks.

**Order summary**

- Product images, names, selected variants, prices, and quantity controls.
- Subtotal, delivery charge, and grand total.
- Shipping options:
  - **Dhaka: BDT 80**
  - **Outside Dhaka: BDT 120**
- Default payment method: **Cash on Delivery**.

For this prototype, selecting Dhaka district should select the Dhaka shipping option; other districts should select Outside Dhaka. Keep this mapping configurable for later backend rules.

Validate required fields and Bangladesh phone-number formats, allowing common local and international formatting. Show clear inline errors and preserve entered information when validation fails.

Submitting checkout should create a **mock order** and show an order-confirmation page with an order reference, customer details, purchased items, delivery charge, and total. Clearly indicate that this is a demo order and no real order has been sent.

### 6. Admin panel

Build the admin panel under `/admin`, with a separate login screen and protected routes.

Use environment-configured admin credentials for the prototype. Credential validation must happen server-side; never expose credentials in client code, public environment variables, or browser storage. Use a secure session mechanism and protect admin data operations as well as pages.

Include:

- **Dashboard:** summary cards and recent orders.
- **Products:** create, edit, delete, images, descriptions, prices, category assignment, variants, stock, and featured status.
- **Categories:** manage top-level categories and choose the three featured navigation categories.
- **Hero slides:** manage images, headings, supporting text, links, order, and visibility.
- **Orders:** view mock orders, customer details, purchased items, totals, and update order status.
- **Store settings:** logo, contact information, footer content, currency configuration, and shipping charges.

Use functional mock-backed interactions rather than decorative buttons. Ensure admin edits are reflected in the storefront through a shared mock data source. Document how prototype data is persisted and any limitations.

### 7. Frontend architecture and future API integration

- Follow the existing project’s framework and conventions if a project already exists.
- Otherwise, choose a suitable modern stack and briefly explain the choice.
- Create reusable components and consistent design tokens.
- Define clear data models for products, variants, categories, hero slides, cart items, orders, and store settings.
- Place data access behind a dedicated service or repository layer.
- Keep mock fixtures and mock operations separate from presentation components.
- Make switching from mock services to real APIs straightforward.
- Include realistic yarn products with varied colors, weights, prices, availability, and multiple images.
- Use stable image assets and graceful image fallbacks.
- Provide loading, empty, success, and error states for relevant flows.
- Do not implement real payment processing or depend on unavailable backend APIs.



### 8. Quality and acceptance criteria

The completed prototype should:

- Work smoothly on mobile, tablet, and desktop without horizontal overflow.
- Support the full journey: browse → search or filter → select variant → cart → guest checkout → mock confirmation.
- Preserve cart and wishlist data after refresh.
- Calculate variant prices, quantities, shipping charges, and totals correctly.
- Provide working admin management flows and protected admin access.
- Use semantic HTML, labeled inputs, keyboard navigation, visible focus states, sufficient contrast, and accessible touch targets.
- Optimize images and animations for mobile performance.
- Avoid misleading discounts, fabricated reviews, or artificial urgency.
- Have no broken navigation, unexplained inactive controls, or uncaught console errors.

Deliver the implemented application, setup instructions, an example environment file without secrets, and a concise explanation of the mock data layer and future API integration points. Verify the main shopping and admin flows, and report any remaining limitations.

Start by inspecting the existing project, then implement the frontend prototype using sensible defaults. Ask questions only when a missing detail genuinely blocks implementation.

---

