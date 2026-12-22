# Dinh dưỡng 7 Ngày

A single-context domain covering weekly Vietnamese meal planning, nutrition tracking, grocery aggregation, kitchen prep, and reading guides.

## Language

**System Template**:
The read-only, versioned baseline collection of **Food Items**, **Menu Plans**, **Stores**, **Shopping Trips**, **Prep Steps**, and **Kitchen Timer Presets** curated for the application.
_Avoid_: Global data, master snapshot, default dataset

**Personal Workspace**:
An authenticated user's private, independently forked copy of the **System Template** where the user owns and modifies all editable planning data.
_Avoid_: User snapshot, user copy, profile state, account data

**Food Item**:
A canonical ingredient or packaged food with standard nutrition values per base quantity, retail pack specification, price, and default **Store**.
_Avoid_: Ingredient, product, catalog entry

**Pantry Staple**:
A **Food Item** flagged as kept in the kitchen long-term and excluded from recurring weekly **Shopping List** totals.
_Avoid_: Dry goods, condiment, excluded item

**Menu Plan**:
A themed 7-day meal schedule containing **Meals** and associated **Prep Steps**.
_Avoid_: Preset, weekly theme, meal schedule

**Meal**:
A single breakfast, lunch, or dinner slot within a day of a **Menu Plan**, composed of one or more **Meal Entries**.
_Avoid_: Dish, recipe, meal slot

**Meal Entry**:
A quantitative reference pairing one **Food Item** with an exact amount inside a **Meal**.
_Avoid_: Ingredient line, portion row

**Store**:
A shopping destination (supermarket, convenience chain, or wet market) used to group and filter **Food Items** and **Shopping List** rows.
_Avoid_: Market, vendor, shop

**Shopping Trip**:
A named window of days in the week (such as Trip 1 or Trip 2) that groups grocery demand for purchasing and **FIFO Inventory** calculation.
_Avoid_: Period, batch, shopping window

**Shopping List**:
The derived list of items to buy for a selected scope (a **Shopping Trip**, a full week, or a single day), combining **Menu Plan** demand with any **Ad-hoc Shopping Items**.
_Avoid_: Grocery list, cart

**Ad-hoc Shopping Item**:
A manual grocery entry added outside any **Menu Plan**, assigned to a **Store** and a **Shopping Trip** or day.
_Avoid_: Extra item, manual grocery item

**FIFO Inventory**:
The first-in, first-out stock tracking model that carries surplus retail packs bought in earlier **Shopping Trips** or days forward to offset later demand.
_Avoid_: Stock carryover, leftover tracker

**Macro Target**:
A user's desired daily energy and protein budget, with derived carbohydrate and fat targets used to evaluate or scale a **Menu Plan**.
_Avoid_: Calorie goal, diet profile

**Prep Step**:
A timed kitchen preparation instruction attached to a specific **Menu Plan**.
_Avoid_: Kitchen instruction, Sunday prep task

**Kitchen Timer Preset**:
A saved countdown label and duration available in the kitchen timer view.
_Avoid_: Countdown button, timer shortcut

**Nutrition Guide**:
The shared, read-only editorial collection of balanced-plate guidance and nutrition articles.
_Avoid_: Knowledge base, blog, magazine
