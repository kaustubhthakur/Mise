# MISE

**Run your shop. Get found by your neighbourhood.**

MISE is a local commerce platform for small traders, vendors, and retail shops. Shop owners use it to manage stock, transactions, suppliers, and customers. Every shop also gets its own public page, so people nearby can find it and see what it sells.


## Why MISE

A small shop's stock often lives in a notebook or in the owner's head. Customers nearby can't see it, so they order online or walk from shop to shop asking.

MISE puts both sides on the same data. When a shop owner records a purchase or a sale, the shop's public page can reflect it. The work of running the shop is also what makes it discoverable.

## Game changers (planned)

> These three features are on the roadmap and are not available yet. Each one depends on having shop inventory and customer discovery in the same platform.

### 1. Find & Hold: search every shelf nearby

A customer searches for a product, not a shop. MISE shows which nearby shops have it in stock, how far away they are, and the price. One tap asks the shop to hold it for pickup.

- **Live stock search** across all registered shops within the customer's radius.
- **Hold for pickup** reserves the item for a limited time once the shop accepts. Unclaimed holds go back into stock automatically.
- **Stock freshness** shows when the shop last confirmed the item, so customers know how far to trust the result.

```text
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│    Customer   │    │ Picks a shop, │    │  Shop accepts │
│ searches item │───►│ asks for hold │───►│    the hold   │
└───────────────┘    └───────────────┘    └───────┬───────┘
              ┌──────────────────────────────┬────┘
              ▼                              ▼
┌──────────────────────────┐   ┌──────────────────────────┐
│    Picked up in time:    │   │      Hold expires:       │
│      sale recorded       │   │    item back in stock    │
└──────────────────────────┘   └──────────────────────────┘
```

**Why it matters:** customers get the item today without calling around, and shops win sales that would have gone online.

### 2. Demand Radar: know what the neighbourhood wants

When customers search for something no nearby shop has, that search is a missed sale. Demand Radar collects those searches and shows shop owners what to stock next.

- **Unmet demand alerts**, for example: *"18 people within 2 km searched for A4 graph paper this week. No shop nearby has it."*
- **Restock suggestions** that combine local searches with the shop's own sales history.
- **Private by design:** shops see grouped totals only, never who searched or where they were.

**Why it matters:** a small shop gets the kind of demand data that usually only large retailers have.

### 3. Group Buy: small shops, bulk prices

One small shop rarely orders enough to get a supplier's best price. Group Buy lets nearby shops combine their orders for the same product.

- **Shared orders** that nearby shops can join before a closing date.
- **Price tiers** that show how much more is needed to unlock the next discount.
- **Automatic stock entry** for each shop's share when the delivery is confirmed.

**Why it matters:** independent shops can compete with larger chains on price while staying independent.

### How they work together

```text
              ┌─────────────────────────────────┐
              │ Customer searches for a product │
              └────────────────┬────────────────┘
                               ▼
              ┌─────────────────────────────────┐
      ┌─ Yes ─┤         In stock nearby?        ├─ No ─┐
      │       └─────────────────────────────────┘      │
      ▼                        ▲                       ▼
┌───────────────────┐          │          ┌───────────────────┐
│    FIND & HOLD    │          │          │    DEMAND RADAR   │
│  Shop holds item  │          │          │    Alerts shops   │
└─────────┬─────────┘          │          └─────────┬─────────┘
          ▼                    │                    ▼
┌───────────────────┐  ┌───────┴──────┐   ┌───────────────────┐
│ Customer picks up │  │ Now in stock │◄──│     GROUP BUY     │
│   from the shop   │  │    nearby    │   │     Bulk price    │
└───────────────────┘  └──────────────┘   └───────────────────┘
```

Every search ends in a sale or tells local shops what to stock next.

---

## Core features

### For shop owners

| Feature | What it does |
| --- | --- |
| **Business profile** | Create and manage the shop's details and category. |
| **Inventory** | Track products, stock levels, and availability. |
| **Product organization** | Sort products into categories and storage locations: warehouse, shelf, or box. |
| **Stock entries and exits** | Record purchases, sales, and adjustments. |
| **Transactions** | Keep a record of the shop's transactions. |
| **Suppliers and customers** | Manage contacts and business relationships in one place. |
| **Insights** | Monitor inventory, sales, and overall activity. |
| **Digital storefront** | Get an automatically generated public page with products and shop details. |

### For customers

| Feature | What it does |
| --- | --- |
| **Nearby shops** | See registered shops around your current location automatically. |
| **Adjustable radius** | Choose how far to look. |
| **Product discovery** | Explore products listed by nearby shops. |
| **Shop pages** | View each shop's profile, products, and details. |
| **Direct contact** | Get in touch with the shop directly. |

---

## How it works

### For shop owners

```text
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│ Create account│    │      Add      │    │     Assign    │
│  and profile  │───►│    products   │───►│    storage    │
└───────────────┘    └───────────────┘    └───────┬───────┘
                             ┌────────────────────┘
                             ▼
      ┌─────────────────────────────────────────────┐
      │            Record stock movements           │
      │       purchase  ·  sale  ·  adjustment      │
      └──────────┬───────────────────────┬──────────┘
                 ▼                       ▼
      ┌─────────────────────┐ ┌─────────────────────┐
      │     Transactions    │ │  Digital storefront │
      └──────────┬──────────┘ └──────────┬──────────┘
                 ▼                       ▼
      ┌─────────────────────┐ ┌─────────────────────┐
      │  Insights dashboard │ │  Found by customers │
      └─────────────────────┘ └─────────────────────┘
```

### For customers

```text
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│      Open     │    │ Allow location│    │ Set discovery │
│      MISE     │───►│     access    │───►│     radius    │
└───────────────┘    └───────────────┘    └───────┬───────┘
        ┌─────────────────────────────────────────┘
        ▼
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│   See nearby  │    │ Browse a shop │    │    Contact    │
│     shops     │───►│  and products │───►│    the shop   │
└───────────────┘    └───────────────┘    └───────────────┘
```

---

## Architecture

The business and customer sides share one data layer, so shop updates and customer discovery use the same information.

```text
┌───────────────────────────┐   ┌───────────────────────────┐
│     BUSINESS PLATFORM     │   │     CUSTOMER PLATFORM     │
│                           │   │                           │
│   Profile and storefront  │   │     Location discovery    │
│   Products and inventory  │   │      Product listings     │
│ Transactions and insights │   │         Shop pages        │
│  Suppliers and customers  │   │       Direct contact      │
└─────────────┬─────────────┘   └───────────────────────────┘
              │                               ▲
              ▼                               │
┌─────────────────────────────────────────────┴─────────────┐
│                     SHARED DATA LAYER                     │
│                                                           │
│        Businesses   ·   Products   ·   Transactions       │
└───────────────────────────────────────────────────────────┘
```

---

## Roadmap

The planned order, because each step builds on the one before it:

- [ ] **Find & Hold:** live stock search, pickup holds, and stock freshness
- [ ] **Demand Radar:** unmet demand alerts and restock suggestions
- [ ] **Group Buy:** shared supplier orders and price tiers

---

## Vision

We want every small shop to have the tools and visibility of a large retailer, and every customer to know what's available around the corner.

**MISE: making every local business discoverable.**
