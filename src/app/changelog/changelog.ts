// A nested array right after a line shows as sub-bullets under that line.
export type Change = string | Change[];

interface Release {
  date: string;
  version: string;
  changes: Change[];
  type?: 'feature' | 'data';
}

interface ChangelogData {
  releases: Release[];
}

const changelogData: ChangelogData = {
  releases: [
    {
      date: '2026-12-31',
      version: '1.47.1',
      changes: [
        'Added Eighth Edition Oversized Box Toppers',
        'Added Ninth Edition Oversized Box Toppers',
        'Added Marvel Super Heroes Helper Cards',
        'Updated Secret Lair Drop Series',
        'Updated Happy Holidays',
        'Updated Media Inserts',
        'Updated Unknown Event',
      ],
      type: 'data',
    },
    {
      date: '2026-12-26',
      version: '1.47.0',
      changes: [
        'Added mana cost, color, and color identity to printed checklists',
        'Added advanced options for regular or foil copies for printed checklists',
      ],
      type: 'feature',
    },
    {
      date: '2026-12-25',
      version: '1.46.0',
      changes: [
        'Added an optional, cosmetic snowfall effect for accounts that have ever supported the site on Patreon',
        'Fixed re-syncing with Patreon lowering your highest tier',
      ],
      type: 'feature',
    },
    {
      date: '2026-12-24',
      version: '1.45.0',
      changes: [
        'Added a currency selector. You can now view prices in 30 currencies, converted from US dollars with an exchange rate that updates daily. Change it on your account page or in the settings menu. Note that current vendors still only sell cards in USD, and that prices may vary in your region. Adding support for Cardmarket is on my radar. :)',
        'Price filters and goal price rules can be entered in your currently selected currency.',
      ],
      type: 'feature',
    },
    {
      date: '2026-12-20',
      version: '1.44.0',
      changes: [
        'Added support for lists to MTG CB! This includes plain lists, tradelists for cards you want to trade away, and wishlists for cards you want to acquire. Wishlists can also be shared as gift lists, where your friends can buy cards from it and then mark them as purchased.',
        'Added the ability to print checklists from the browse view, collection view, set view, goal view, and from the new lists views.',
      ],
      type: 'feature',
    },
    {
      date: '2026-12-15',
      version: '1.43.3',
      changes: [
        'Updated Secret Lair Drop Series',
        'Updated MagicFest Promos',
        'Updated Media Inserts',
        'Updated Mystery Booster Commander Edition',
        'Updated Secret Lair Showdown',
        'Updated The List: Double Masters',
        'Updated The List: Foundations Jumpstart',
        'Updated The Zeta Set',
        'Updated WPN Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-12-15',
      version: '1.43.2',
      changes: ['Updated card legalities (again!)'],
      type: 'data',
    },
    {
      date: '2026-11-30',
      version: '1.43.1',
      changes: ['Updated card legalities'],
      type: 'data',
    },
    {
      date: '2026-11-19',
      version: '1.43.0',
      changes: ['Improved the look and feel of message boxes and tags across the site.'],
    },
    {
      date: '2026-11-18',
      version: '1.42.0',
      changes: ['Added Color Identity filter to searches and collection goals.'],
    },
    {
      date: '2026-11-17',
      version: '1.41.4',
      changes: [
        'Fixed an issue that sometimes prevented new versions of the site from being deployed if there was a failure fetching fonts from Google',
      ],
    },
    {
      date: '2026-11-17',
      version: '1.41.3',
      changes: ['Added Star Trek Tokens'],
      type: 'data',
    },
    {
      date: '2026-11-12',
      version: '1.41.2',
      changes: ['Updated Star Trek'],
      type: 'data',
    },
    {
      date: '2026-11-12',
      version: '1.41.1',
      changes: [
        'Updated Spotlight Series',
        'Updated WPN Promos',
        "Added Marvel's History of Heroes",
        'Updated The Big Score Promos',
        'Updated Secret Lair',
        'Updated MagicFest Promos',
        'Updated Media Inserts',
        'Updated The List',
        'Updated Unknown Event',
        'Added Star Trek Art Series',
      ],
      type: 'data',
    },
    {
      date: '2026-11-11',
      version: '1.41.0',
      changes: [
        "Carried over support for 0 quantities in all import formats. In Replace mode it sets that card's quantity to 0. In Add mode it is ignored.",
        "Added a \"Don't change finishes (foil or non-foil) that aren't in the CSV\" option to Replace mode. With it on, a CSV that only has a card's foils leaves its non-foils alone and vice versa. With it off, Replace works like it always has and the missing finish is set to 0. This is the default behavior since that's how most export formats work. They don't export what you don't have.",
        'Some import fixes:',
        [
          'Fixed Add mode removing a card when using the MTG CB format and its row had 0 for both quantities',
          'Quantity errors now show the column and the value that failed instead of the whole row',
          'Custom CSV now treats "etched" in the foil column as foil',
        ],
      ],
    },
    {
      date: '2026-11-10',
      version: '1.40.2',
      changes: [
        'Even more bug fixes:',
        ['The Back button now remembers which page of results you were on', 'Release date filters are now inclusive'],
      ],
    },
    {
      date: '2026-11-04',
      version: '1.40.1',
      changes: [
        'Some more bug fixes:',
        [
          'Fixed set filters like "NOT Promo" being ignored on collection set lists when a goal is selected',
          'Fixed collection set lists sorted by name not matching the order on Browse',
          'Fixed the Back button getting stuck after opening an old link that had a goal in it',
          'Update Cards flow now also finds double-sided tokens from bonus sheets like The Big Score and Breaking News',
        ],
      ],
    },
    {
      date: '2026-11-03',
      version: '1.40.0',
      changes: [
        'Added a "Price (Owned)" sort to collections and goals. It sorts by the price of the copies you own. If you own both foil and non-foil, it sorts by the highest of the two.',
        'Some sorting fixes:',
        [
          'Made it so cards with no mana value or collector number data sort to the bottom instead of the top',
          'Made quantity sorting on goals when there are ties to list them A to Z like the rest of the site',
          'Made sorting sets by release date more predictable in case of ties',
        ],
      ],
    },
    {
      date: '2026-11-03',
      version: '1.39.3',
      changes: ['Updated The List'],
      type: 'data',
    },
    {
      date: '2026-11-02',
      version: '1.39.2',
      changes: ['Added Star Trek and its related sets'],
      type: 'data',
    },
    {
      date: '2026-11-02',
      version: '1.39.1',
      changes: [
        'Fixed table rows flickering between one and two lines at some window sizes only if the table row were at the edge of the display and had a text item wrapping to two lines -- it was a fun one to reproduce :)',
      ],
    },
    {
      date: '2026-10-29',
      version: '1.39.0',
      changes: [
        'Improved page titles and social previews',
        'Fixed card searches with apostrophes finding nothing when typed on a phone since they default to the curly apostrophe instead of the straight one',
        "Fixed Jump to Set keeping the card name from your last search -- it wasn't in some cases",
        'Some small bug fixes:',
        [
          'Fixed faded goal cards flashing bright when tapped on phones. Long-press one to see it at full brightness.',
          'Fixed shared set pages adding extra steps to the Back button',
        ],
      ],
    },
    {
      date: '2026-10-27',
      version: '1.38.6',
      changes: [
        'Updated Secret Lair Drop Series',
        'Fixed goal summaries sometimes not including color and rarity in its description',
        'Fixed format legality not being remembered like other search filters',
        'Fixed table CSV downloads so cells that could be interpreted as formulas in Excel are properly escaped (Thanks, +2 Mace)',
        'Fixed set costs to complete lagging up to a day behind card prices depending on cache timing',
      ],
    },
    {
      date: '2026-10-27',
      version: '1.38.5',
      changes: [
        'Fixed the History page showing an error when a user was not logged in -- it now politely redirects to the login page instead',
      ],
    },
    {
      date: '2026-10-27',
      version: '1.38.4',
      changes: ['Fixed some invalid requests showing up as server errors'],
    },
    {
      date: '2026-10-24',
      version: '1.38.3',
      changes: ['Improved layout shift on the collection page when a goal is loading'],
    },
    {
      date: '2026-10-24',
      version: '1.38.2',
      changes: ['Improved collection goal calculation efficiency by reducing number of calls during pagination'],
    },
    {
      date: '2026-10-23',
      version: '1.38.1',
      changes: [
        'Some small bug fixes:',
        [
          'Fixed some share links not opening',
          "Fixed a location's own sub-locations showing up as options when picking its parent",
          'Fixed clearing a location description not saving',
          'Fixed a collection-only sort sometimes leaving sets in oldest-first order when it got reset',
        ],
      ],
    },
    {
      date: '2026-10-23',
      version: '1.38.0',
      changes: [
        'A bunch of little fixes and improvements, including:',
        [
          'Added Edit Goal to the collection menu when a goal is selected',
          "Artist names in table view now link to that artist's cards",
          'Added 6, 7 and 8 cards per row options for grid view',
          'Moved the "Include current view" toggle below the share link',
          'Fixed large page numbers not fitting in the pagination buttons',
          'Made the Grid, Table, Sort, Share and menu buttons the same height',
          'Fixed table CSV downloads leaving the price blank when the table showed a fallback price',
          'Fixed the buy buttons on set pages opening expanded when the set grid setting was expanded (that setting is just intended for individual grid items)',
          'Fixed a warning icon showing in the selected sort option',
          'Fixed private collections showing a second "No cards found" message -- that looked ugly',
          'Fixed the goal header causing a layout shift while it was loading',
          'Fixed the Mass Update and Locations panels touching when both were open',
          'Goal search fields now stop at 2,000 characters instead of failing on save',
          'Supporter cards on the Patrons page now load as you scroll instead of all at once',
        ],
      ],
      type: 'feature',
    },
    {
      date: '2026-10-22',
      version: '1.37.13',
      changes: ['Fixed red/green table row setting applying on browse pages'],
    },
    {
      date: '2026-10-22',
      version: '1.37.12',
      changes: ['Fixed price sorting so cards with no price always show last'],
    },
    {
      date: '2026-10-22',
      version: '1.37.11',
      changes: ['Improved handling of whitespace between words when searching'],
    },
    {
      date: '2026-10-22',
      version: '1.37.10',
      changes: [
        'Added Reality Fracture Art Series',
        'Added Reality Fracture Art Series (Signed)',
        'Added The Hobbit Art Series',
        'Added The Hobbit Art Series (Signed)',
        'Added The Hobbit Eternal Art Series',
        'Fixed squashed images on sideways Art Series cards',
      ],
      type: 'data',
    },
    {
      date: '2026-10-20',
      version: '1.37.9',
      changes: ['Fixed regular quantity changes not saving if you changed the foil quantity right after'],
    },
    {
      date: '2026-10-20',
      version: '1.37.8',
      changes: ['Fixed quantity clicks in grid view sometimes flashing back to the old number and not all saving'],
    },
    {
      date: '2026-10-20',
      version: '1.37.7',
      changes: [
        'Updated Convention Promos, Store Championship Promos, and WPN Promos',
        'Fixed shared links sometimes opening with a different sort than the one they were shared with',
      ],
      type: 'data',
    },
    {
      date: '2026-10-13',
      version: '1.37.6',
      changes: ['Updated Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2026-10-13',
      version: '1.37.5',
      changes: ['Made spacing consistent at bottom of page between content and pagination controls'],
    },
    {
      date: '2026-10-13',
      version: '1.37.4',
      changes: ['Updated card legalities'],
      type: 'data',
    },
    {
      date: '2026-10-12',
      version: '1.37.3',
      changes: [
        'Fixed an annoying cornercase where trying to remove cards from a location whose finish had been overriden would prompt you unnecessarily to override the finish again',
      ],
    },
    {
      date: '2026-10-11',
      version: '1.37.2',
      changes: ['Fixed goals staying in a selected state even after being deleted'],
    },
    {
      date: '2026-10-10',
      version: '1.37.1',
      changes: ['Fixed a bug rendering set release dates for users in some timezones'],
    },
    {
      date: '2026-10-10',
      version: '1.37.0',
      changes: [
        'Oracle text now shows mana, tap and other symbols graphically instead of text',
        'Fixed some hybrid and Phyrexian mana costs showing blank or wrong symbols',
      ],
    },
    {
      date: '2026-10-09',
      version: '1.36.0',
      changes: [
        'Mass Update can target basic lands and special cards once more, along with commons with or without basic lands',
        'Fixed a bug where Mass Updates could affect cards that were retired from the database',
        'Draft cube purchases and prices no longer include basic lands -- this just makes more sense',
      ],
    },
    {
      date: '2026-10-09',
      version: '1.35.19',
      changes: ['Fixed the "no foil" pop-up covering the regular add button in grid view at some resolutions'],
    },
    {
      date: '2026-10-09',
      version: '1.35.18',
      changes: [
        'Fixed Moxfield imports missing cards from The List and Mystery Booster',
        'Improved importer strictness and accuracy when ambiguities are possible in some import formats',
      ],
    },
    {
      date: '2026-10-08',
      version: '1.35.17',
      changes: ['Fixed location names showing as "undefined" when exporting or copying cards from the table view'],
    },
    {
      date: '2026-10-06',
      version: '1.35.16',
      changes: [
        'Updated Secret Lair Drop Series',
        'Added Foundations Commander Tokens',
        'Updated Unknown Event',
        'Updated WPN Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-10-06',
      version: '1.35.15',
      changes: [
        'Added Promo Pack: Reality Fracture',
        'Added Reality Fracture Tokens',
        'Added Reality Fracture Commander Tokens',
        'Updated The Big Score Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-10-04',
      version: '1.35.14',
      changes: ['Added a confetti celebration when you complete a collection goal'],
    },
    {
      date: '2026-10-02',
      version: '1.35.13',
      changes: [
        'Fixed the Owned filter and collection sorts not working on shared collection links',
        'Shared collection links now open showing only owned cards and sets by default',
      ],
    },
    {
      date: '2026-10-01',
      version: '1.35.12',
      changes: ['Added the player Bio and Decklist cards to Pro Tour Collector Set'],
      type: 'data',
    },
    {
      date: '2026-10-01',
      version: '1.35.11',
      changes: [
        'Correctly sorted binders on my bookshelf (thanks, Reddit)',
        'Updated binder image on Binder Templates page',
      ],
    },
    {
      date: '2026-09-29',
      version: '1.35.10',
      changes: ['Fixed card searches silently failing when a very long list was pasted into the search box'],
    },
    {
      date: '2026-09-29',
      version: '1.35.9',
      changes: ['Fixed pages showing an error for people whose browser blocks site storage or all cookies'],
    },
    {
      date: '2026-09-29',
      version: '1.35.8',
      changes: [
        'Added Mystery Booster Commander Edition',
        'Added Japan Standard Cup',
        'Updated Foundations Commander',
        'Updated Secret Lair',
      ],
      type: 'data',
    },
    {
      date: '2026-09-27',
      version: '1.35.7',
      changes: [
        'Fixed the data on thousands of more cards and sets -- things like sets that were missing set types, cards that were missing the flavor text of their other side when double-sided, typos, incorrect images, duplicates, cards that were never printed, etc.',
      ],
    },
    {
      date: '2026-09-26',
      version: '1.35.6',
      changes: [
        'Fixed the data on thousands of cards, including typos, missing rules text for multi-face cards, and tagging cards that were never printed',
      ],
    },
    {
      date: '2026-09-22',
      version: '1.35.5',
      changes: [
        'Added Reality Fracture',
        'Added Reality Fracture Variants',
        'Added Reality Fracture Commander',
        'Added Reality Fracture Commander Variants',
        'Added Reality Fracture Bundle Promos',
        'Added Reality Fracture Secret Lair Bundle',
        'Updated Special Guests',
      ],
      type: 'data',
    },
    {
      date: '2026-09-20',
      version: '1.35.4',
      changes: [
        'Updated TCGPlayer price bindings for thousands of cards',
        'Marked several duplicate cards from MH3 for the card replacement page',
      ],
    },
    {
      date: '2026-09-18',
      version: '1.35.3',
      changes: [
        'Updated Convention Promos, MagicFest Promos, Forgotten Realms Oversized Cards, Media Inserts, Secret Lair Showdown, Spotlight Series, The List, Unknown Event, and WPN Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-09-17',
      version: '1.35.2',
      changes: [
        'Split 78 Buy-a-Box, Release Event, Store Championship, Pro Tour, and Open House promos into 26 new subsets',
        'Oversized planes, schemes, and display commanders moved to 20 new subsets',
        'Eighth and Ninth Edition starter-deck cards moved to their own subsets',
        'Added HarperPrism Book Promos and Dragon Con as their own sets',
        'Planeswalker Deck and Welcome Deck cards moved to 13 new Variants subsets',
      ],
      type: 'data',
    },
    {
      date: '2026-09-16',
      version: '1.35.1',
      changes: ['Links inside set and card notes now take you to your collection pages when you are signed in'],
    },
    {
      date: '2026-09-16',
      version: '1.35.0',
      changes: ['Added Update Available notice for out-of-date card entries in table view'],
    },
    {
      date: '2026-09-15',
      version: '1.34.4',
      changes: [
        'Added The Zeta Set',
        'Updated Secret Lair Drop Series',
        'Moved some double-sided tokens around and added notes to their sets',
        'Fixed some missing card data for which cards could be foil',
      ],
      type: 'data',
    },
    {
      date: '2026-09-10',
      version: '1.34.3',
      changes: ['Split 26 Bundle promos into their own bundle subsets'],
      type: 'data',
    },
    {
      date: '2026-09-10',
      version: '1.34.2',
      changes: ['Split 1311 Prerelease cards into their own prerelease subsets'],
      type: 'data',
    },
    {
      date: '2026-09-10',
      version: '1.34.1',
      changes: ['Added Magic Premiere Shop sets'],
      type: 'data',
    },
    {
      date: '2026-09-09',
      version: '1.34.0',
      changes: [
        'Fixed goal editor card selection getting stuck on "Loading..." when editing a goal whose cards have since been replaced',
        'Goal editor now directs you to Update Cards page if you had any cards included or excluded that have since been replaced',
      ],
    },
    {
      date: '2026-09-08',
      version: '1.33.1',
      changes: [
        'Fixed release date sorting so promos from aggregate sets like Magic Player Rewards appear in the year they were actually printed',
        'Fixed collection goals with "count cards from any set" sorting some cards by a printing that is not in the goal',
      ],
    },
    {
      date: '2026-09-08',
      version: '1.33.0',
      changes: [
        'Added notes to card and set pages -- especially useful for cards that were printed in multiple sets but are physically indistinguishable, so must live in only one',
      ],
    },
    {
      date: '2026-09-08',
      version: '1.32.6',
      changes: [
        'Reorganized The List into 240 subsets, with Mystery Booster now part of The List',
        'Labeled some cards as never printed and integrated into the Update Cards page flow',
      ],
    },
    {
      date: '2026-09-03',
      version: '1.32.5',
      changes: [
        'Punch cards, checklists, substitute cards now live in their own helper sets',
        'The Teenage Mutant Ninja Turtles Eternal boss deck has been moved to its own set',
      ],
      type: 'data',
    },
    {
      date: '2026-09-03',
      version: '1.32.4',
      changes: ['Fixed card images in the first row showing "Image not available" after using "Jump to Subset"'],
    },
    {
      date: '2026-09-03',
      version: '1.32.3',
      changes: [
        'Set pages with a collection goal now point you to subsets that still have missing cards instead of showing "No cards found"',
      ],
    },
    {
      date: '2026-09-03',
      version: '1.32.2',
      changes: ['Updated several dependencies to improve performance and security'],
    },
    {
      date: '2026-08-31',
      version: '1.32.1',
      changes: [
        'Fixed an issue where overzealous anti-bot configuration caused user registration and account management to fail',
      ],
    },
    {
      date: '2026-08-29',
      version: '1.32.0',
      changes: [
        'Added Frames and Release Date filters to card search and collection goals',
        'Updated card legality data across formats',
      ],
    },
    {
      date: '2026-08-29',
      version: '1.31.0',
      changes: ['Added Full Art, Borders and Frame Effects filters to card search and collection goals'],
    },
    {
      date: '2026-08-29',
      version: '1.30.0',
      changes: [
        'Sorting by name now matches the order Wizards uses when they number a set',
        'A space now ends a word when sorting, so "Boom Scholar" comes before "Boommobile" instead of after it',
        'Cards starting with an article like "The", "A" or "An" are now filed under the word that follows, so "The Aetherspark" sits with the A\'s instead of the T\'s',
        'Set names sort the same way',
      ],
    },
    {
      date: '2026-08-27',
      version: '1.29.0',
      changes: ['Improved compression for faster load times'],
    },
    {
      date: '2026-08-26',
      version: '1.28.13',
      changes: ['Fixed collection csv imports to improve their accuracy'],
    },
    {
      date: '2026-08-26',
      version: '1.28.12',
      changes: [
        'Split 3,313 Secret Lair cards into the 412 sets matching their original Secret Lair drops',
        'Fixed set type names being displayed with missing capitalization, such as "Secret lair" instead of "Secret Lair"',
      ],
    },
    {
      date: '2026-08-26',
      version: '1.28.11',
      changes: [
        'Fixed the "Show Subsets" toggle so that turning it off now also hides Secret Lair drops and other sets that belong to a subset group',
        'Fixed the Jump to Set menu so that main sets are listed ahead of Secret Lair drops and other subsets',
      ],
    },
    {
      date: '2026-08-26',
      version: '1.28.10',
      changes: ['Connected 231 sets to their parent sets and to relevant subset groups'],
      type: 'data',
    },
    {
      date: '2026-08-25',
      version: '1.28.9',
      changes: ['Added missing double-sided tokens for The List, The Walking Dead Secret Lair, and Challenger Decks'],
      type: 'data',
    },
    {
      date: '2026-08-23',
      version: '1.28.8',
      changes: [
        'Added double-sided tokens and reorganized token sets for Ikoria: Lair of Behemoths, The List, Hour of Devastation, and Amonkhet',
      ],
      type: 'data',
    },
    {
      date: '2026-08-22',
      version: '1.28.7',
      changes: [
        "Added double-sided tokens and reorganized token sets for Strixhaven: School of Mages, Commander Legends: Battle for Baldur's Gate, Unfinity, The Big Score, Breaking News, Fallout, Doctor Who, Warhammer 40,000, Unsanctioned, Archenemy: Nicol Bolas, Planechase Anthology, Modern Event Deck 2014, Game Night 2019, Game Night: Free-for-All, and the Guilds of Ravnica and Ravnica Allegiance Guild Kits",
      ],
      type: 'data',
    },
    {
      date: '2026-08-21',
      version: '1.28.6',
      changes: [
        "Added double-sided tokens and reorganized token sets for The Brothers' War, March of the Machine, The Lord of the Rings: Tales of Middle-earth, Commander Legends, Commander Masters, Modern Horizons, Modern Horizons 2, and Double Masters 2022",
      ],
      type: 'data',
    },
    {
      date: '2026-08-18',
      version: '1.28.5',
      changes: [
        'Updated Secret Lair Drop Series',
        'Updated various promo sets',
        'Added double-sided tokens for The Hobbit',
        'Split Marvel Super Heroes Commander into Marvel Super Heroes Jumpstart and Marvel Super Heroes Beginner Box',
        'Fixed sorting cards by price when browsing a specific set and filtering by cards missing from a goal',
      ],
    },
    {
      date: '2026-08-12',
      version: '1.28.4',
      changes: ['Updated Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2026-08-11',
      version: '1.28.3',
      changes: [
        'Added double-sided tokens and reorganized token sets for Modern Horizons 3, Murders at Karlov Manor, The Lost Caverns of Ixalan, Phyrexia: All Will Be One, Wilds of Eldraine, Streets of New Capenna, and Adventures in the Forgotten Realms',
      ],
      type: 'data',
    },
    {
      date: '2026-08-10',
      version: '1.28.2',
      changes: ['Updated card legalities across formats'],
      type: 'data',
    },
    {
      date: '2026-08-09',
      version: '1.28.1',
      changes: ['Added double-sided tokens and reorganized token sets for Outlaws of Thunder Junction'],
      type: 'data',
    },
    {
      date: '2026-08-06',
      version: '1.28.0',
      changes: ["Added support for Journey's End Games"],
      type: 'feature',
    },
    {
      date: '2026-08-04',
      version: '1.27.25',
      changes: ['Added The Hobbit, The Hobbit Variants, and The Hobbit Eternal as new sets'],
      type: 'data',
    },
    {
      date: '2026-07-29',
      version: '1.27.24',
      changes: [
        'Added double-sided tokens and reorganized token sets for Innistrad: Crimson Vow and Innistrad: Midnight Hunt',
      ],
      type: 'data',
    },
    {
      date: '2026-07-29',
      version: '1.27.23',
      changes: [
        'Added double-sided tokens and reorganized token sets for Commander 2014, Commander 2015, Commander 2016, Commander 2017, Commander 2018, Commander 2019, Commander 2020, Commander 2021, and Starter Commander Decks',
      ],
      type: 'data',
    },
    {
      date: '2026-07-28',
      version: '1.27.22',
      changes: [
        "Added double-sided tokens and reorganized token sets for Dominaria United, Dominaria Remastered, Ravnica Remastered, Jurassic World Collection, Assassin's Creed, Kaldheim, and Kamigawa: Neon Dynasty",
      ],
      type: 'data',
    },
    {
      date: '2026-07-27',
      version: '1.27.21',
      changes: [
        'Added double-sided tokens and reorganized token sets for Theros Beyond Death, Throne of Eldraine, Core Set 2021, Double Masters, and Zendikar Rising',
      ],
      type: 'data',
    },
    {
      date: '2026-07-26',
      version: '1.27.20',
      changes: ["Migrated Marvel's Spider-Man tokens to double-sided printings"],
      type: 'data',
    },
    {
      date: '2026-07-25',
      version: '1.27.19',
      changes: [
        'Removed several duplicate entries from Secret Lair cards',
        'Fixed foil finish data for 4,390 cards',
        'Updated Secret Lair Drop Series',
        'Migrated tokens to double-sided printings for Lorwyn Eclipsed, Edge of Eternities, Tarkir: Dragonstorm, Aetherdrift, Innistrad Remastered, Foundations, Duskmourn: House of Horrors, and Bloomburrow',
      ],
    },
    {
      date: '2026-07-17',
      version: '1.27.18',
      changes: [
        'Fixed card type filters missing the Battle and Siege types',
        'Added Kindred and Dungeon to the card type filter options',
      ],
    },
    {
      date: '2026-07-16',
      version: '1.27.17',
      changes: ['Migrated Avatar: The Last Airbender tokens to double-sided printings'],
      type: 'data',
    },
    {
      date: '2026-07-14',
      version: '1.27.16',
      changes: [
        'Updated MagicFest Promos',
        'Updated Media Inserts',
        'Updated Pro Tour Promos',
        'Updated Secret Lair Drop Series',
        'Updated Spotlight Series',
        'Updated WPN Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-07-14',
      version: '1.27.15',
      changes: [
        'Updated 2,551 cards to include collector numbers in their names to tell them apart from similar cards',
      ],
      type: 'data',
    },
    {
      date: '2026-07-08',
      version: '1.27.14',
      changes: [
        'Added Marvel Super Heroes tokens',
        'Added Marvel Super Heroes Commander tokens',
        'Added Marvel Super Heroes art cards',
        'Added Marvel Super Heroes Jumpstart front cards',
        'Updated Media Inserts',
      ],
      type: 'data',
    },
    {
      date: '2026-07-02',
      version: '1.27.13',
      changes: ['Migrated Teenage Mutant Ninja Turtles tokens to double-sided printings'],
      type: 'data',
    },
    {
      date: '2026-07-02',
      version: '1.27.12',
      changes: ['Improved double-sided token data to maximize the number of unique faces shown for that specific set'],
    },
    {
      date: '2026-06-26',
      version: '1.27.11',
      changes: ['Updated card legality data for all formats'],
    },
    {
      date: '2026-06-25',
      version: '1.27.10',
      changes: ['Migrated Secrets of Strixhaven tokens to double-sided printings'],
      type: 'data',
    },
    {
      date: '2026-06-25',
      version: '1.27.9',
      changes: [
        'Fixed import issues with ManaBox and some etched cards',
        'Repaired foil treatment data cross several sets',
        'Updated Secret Lair Drop Series',
      ],
    },
    {
      date: '2026-06-24',
      version: '1.27.8',
      changes: ['Fixed goal summary totals counting cards you had manually excluded from the goal'],
    },
    {
      date: '2026-06-18',
      version: '1.27.7',
      changes: ['Fixed the show back face button overlapping the mana cost on flip cards'],
    },
    {
      date: '2026-06-18',
      version: '1.27.6',
      changes: ['Updated The List'],
      type: 'data',
    },
    {
      date: '2026-06-17',
      version: '1.27.5',
      changes: ['Added Marvel Super Heroes', 'Added Marvel Super Heroes Commander', 'Updated Marvel Universe'],
      type: 'data',
    },
    {
      date: '2026-06-11',
      version: '1.27.4',
      changes: ['Added 34 missing special foil treatment cards in Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2026-06-04',
      version: '1.27.3',
      changes: ['Improved accuracy when importing large collections.'],
    },
    {
      date: '2026-06-04',
      version: '1.27.2',
      changes: ['Added reversible back images for 1300+ double-sided cards'],
    },
    {
      date: '2026-06-04',
      version: '1.27.1',
      changes: ['Updated Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2026-06-02',
      version: '1.27.0',
      changes: [
        'Double-sided tokens are getting reworked to represent the actual physical printings — one entry per real-world token product instead of separate halves for each face, with accurate pricing and both faces shown. Rolling out one set at a time over the next few weeks.',
        'Added an Update Cards tool (under Manage Collection) that moves your copies of older token entries onto the new ones. Old entries only show up if you previously recorded them, and disappear once migrated.',
        'Added a 3D flip-card button on double-sided token images in the grid, table, card pages, and Add or Remove Cards page. Coming to other double-sided cards (like transform cards) once their data is added.',
        "Hovering a double-sided token's name in the table view now shows both faces side by side.",
        'Migrated Final Fantasy tokens to double-sided printings',
      ],
      type: 'feature',
    },
    {
      date: '2026-05-12',
      version: '1.26.2',
      changes: [
        'Updated Foundations',
        'Updated MagicFest Promos',
        'Updated Media Inserts',
        'Updated Promo Pack: Foundations',
        'Updated Promo Pack: Modern Horizons 3',
        'Updated Promo Pack: Secrets of Strixhaven',
        'Updated Secret Lair Drop Series',
        'Updated Spotlight Series',
        'Updated Store Championship Promos',
        'Updated The Big Score Promos',
        'Updated The Lost Caverns of Ixalan Art Series',
        'Updated WPN Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-05-08',
      version: '1.26.1',
      changes: ['Improved the accuracy of the TCGPlayer buy buttons.'],
    },
    {
      date: '2026-05-07',
      version: '1.26.0',
      changes: ['Behind-the-scenes performance upgrades for faster page loads and a smoother browsing experience.'],
      type: 'feature',
    },
    {
      date: '2026-05-06',
      version: '1.25.1',
      changes: [
        'Fixed an issue where having two browser tabs open on the site could cause your remembered cards/sets view preference to ping-pong between them.',
      ],
    },
    {
      date: '2026-05-06',
      version: '1.25.0',
      changes: [
        'Added Type and Artist as sort options for cards.',
        'Added Category and Draftable as sort options for sets.',
      ],
      type: 'feature',
    },
    {
      date: '2026-05-06',
      version: '1.24.10',
      changes: ['Fixed sorting cards or sets by clicking a table column header not being remembered between sessions.'],
    },
    {
      date: '2026-05-05',
      version: '1.24.9',
      changes: ['Added 2300+ missing Art Series cards and created 35+ new sets to hold signed and unsigned variants.'],
      type: 'data',
    },
    {
      date: '2026-05-03',
      version: '1.24.8',
      changes: ['Fixed cases where your collection goal could revert to a previous selection.'],
    },
    {
      date: '2026-04-29',
      version: '1.24.7',
      changes: [
        'On the Add or Remove Cards page, clicking the card now opens your collection entry instead of the browse view.',
      ],
    },
    {
      date: '2026-04-29',
      version: '1.24.6',
      changes: [
        'Fixed rare bug with Safari iOS when scrolling through table views',
        'Improved ability to debug future similar issues',
      ],
    },
    {
      date: '2026-04-29',
      version: '1.24.5',
      changes: [
        'Improved how the site updates to a new version for users currently using an older version, along with users who hit the website within a 10 second window, right as it transitions from an older build to a newer build.',
      ],
    },
    {
      date: '2026-04-29',
      version: '1.24.4',
      changes: ['Stability fixes for rare corner cases.'],
    },
    {
      date: '2026-04-28',
      version: '1.24.3',
      changes: ['Fixed an error that could occur when visiting a collection URL with an invalid user ID.'],
    },
    {
      date: '2026-04-28',
      version: '1.24.2',
      changes: [
        'Fixed an error that could occur when importing large or messy collection CSVs, and made imports faster.',
      ],
    },
    {
      date: '2026-04-28',
      version: '1.24.1',
      changes: ['Auto-reload the website if a user visits it right as a new version is deploying'],
    },
    {
      date: '2026-04-28',
      version: '1.24.0',
      changes: ['Added notification for when new website update is available'],
      type: 'feature',
    },
    {
      date: '2026-04-26',
      version: '1.23.0',
      changes: ['Added support for Card Kingdom'],
      type: 'feature',
    },
    {
      date: '2026-04-26',
      version: '1.22.0',
      changes: ['Added Tiny Leaders: Reborn to the format legality filter and card detail pages.'],
      type: 'feature',
    },
    {
      date: '2026-04-26',
      version: '1.21.3',
      changes: ['Added more Secret Lair cards'],
      type: 'data',
    },
    {
      date: '2026-04-26',
      version: '1.21.2',
      changes: ['Improved status message wording and pluralization across the site.'],
    },
    {
      date: '2026-04-25',
      version: '1.21.1',
      changes: ['Added missing surge foils for Final Fantasy Commander Variants'],
      type: 'data',
    },
    {
      date: '2026-04-25',
      version: '1.21.0',
      changes: [
        'Added an "Unassigned" option to the Location filter — show cards you own that haven\'t been placed in any location yet.',
      ],
      type: 'feature',
    },
    {
      date: '2026-04-24',
      version: '1.20.4',
      changes: [
        'Card quantities are now capped at 9999 per card.',
        'CSV import flags any rows whose quantity got capped.',
      ],
    },
    {
      date: '2026-04-23',
      version: '1.20.3',
      changes: ['Fixed goal sort order in specific corner cases when sorting by price.'],
    },
    {
      date: '2026-04-23',
      version: '1.20.2',
      changes: [
        "Improved the accuracy of goal 'Current value' on goal and per-set pages.",
        "Goal 'Current value' now caps each card's contribution at your goal's target quantity — extra copies beyond the target no longer count.",
      ],
    },
    {
      date: '2026-04-22',
      version: '1.20.1',
      changes: [
        'Goal browsing is much faster — pages like a full Commander collection now load in about half the time.',
        'Fixed an inflated result count when filtering a goal by location.',
      ],
    },
    {
      date: '2026-04-21',
      version: '1.20.0',
      changes: [
        'Added "Include banned cards" toggle to the Format Legality filter — include banned cards in searches and goals (e.g., collect every card printed for Modern).',
      ],
      type: 'feature',
    },
    {
      date: '2026-04-21',
      version: '1.19.0',
      changes: [
        'Added Format Legality filter to card browse, collection pages, and goals — filter by Standard, Modern, Commander, Pauper, Vintage, and every other Magic format. Supports both include (playable in these formats) and exclude (not playable in these formats).',
        'Added Format Legality section to card detail pages showing per-format status (Legal, Restricted, Banned, Not Legal) with a distinction for digital-only formats (Alchemy, Historic, Timeless, etc.).',
        'Restricted cards (e.g., Vintage-restricted like Black Lotus) correctly appear in "playable in Vintage" searches — restricted means deckbuildable at 1 copy, not excluded.',
        'Search and Goal Summary descriptions now reflect the active Format Legality filter (e.g., "Searching cards: playable in Modern, not playable in Pauper").',
      ],
      type: 'feature',
    },
    {
      date: '2026-04-20',
      version: '1.18.6',
      changes: ['Improved data and import accuracy for 1200 cards that were missing foil finish data'],
      type: 'data',
    },
    {
      date: '2026-04-19',
      version: '1.18.5',
      changes: ['Added Japanese Strixhaven Mystical Archive', 'Added Japanese Silver Scroll Mystical Archive'],
      type: 'data',
    },
    {
      date: '2026-04-18',
      version: '1.18.4',
      changes: ['Fixed per-set goal buy buttons for certain goal types'],
    },
    {
      date: '2026-04-18',
      version: '1.18.3',
      changes: ['Improved TCGplayer purchase integration for Lorwyn Eclipsed and related sets'],
    },
    {
      date: '2026-04-16',
      version: '1.18.2',
      changes: [
        'Made it easier to find where to support MTG CB',
        'Added direct links to each Patreon tier from the Support page',
      ],
    },
    {
      date: '2026-04-15',
      version: '1.18.1',
      changes: [
        'Added Secrets of Strixhaven',
        'Added Secrets of Strixhaven Mystical Archive',
        'Added Secrets of Strixhaven Variants',
        'Added Secrets of Strixhaven Commander',
        'Added Secrets of Strixhaven Commander Variants',
        'Added Promo Pack: Secrets of Strixhaven',
        'Added Secrets of Strixhaven Tokens',
        'Added Secrets of Strixhaven Commander Tokens',
        'Updated Special Guests',
        'Updated Bundle Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-04-13',
      version: '1.18.0',
      changes: ['Moved to a new hosting provider for improved performance and reliability'],
    },
    {
      date: '2026-04-12',
      version: '1.17.5',
      changes: ['Improved spacing below site-wide notification banners'],
    },
    {
      date: '2026-04-03',
      version: '1.17.4',
      changes: [
        'Fixed a data issue with Warhammer surge foils',
        'Improved importer performance by reducing batch size',
      ],
    },
    {
      date: '2026-03-30',
      version: '1.17.3',
      changes: ['Fixed sorting by quantity placing unowned cards at the end instead of the beginning'],
    },
    {
      date: '2026-03-22',
      version: '1.17.2',
      changes: [
        'Fixed the "Enable Quantity" popup still appearing when decrementing from 1 to 0 in an invalid foil/non-foil field',
      ],
    },
    {
      date: '2026-03-22',
      version: '1.17.1',
      changes: [
        'Fixed the "Enable Quantity" popup appearing every time when decrementing a value in an invalid foil/non-foil field',
      ],
    },
    {
      date: '2026-03-18',
      version: '1.17.0',
      changes: [
        '"Count cards from all sets" goal setting now works with any goal, not just goals filtered by specific sets',
      ],
    },
    {
      date: '2026-03-11',
      version: '1.16.10',
      changes: ['Added 2026 Lunar New Year', 'Added The Big Score Promos', 'Updated Promo Pack: Foundations'],
      type: 'data',
    },
    {
      date: '2026-03-11',
      version: '1.16.9',
      changes: ['Fixed goal card selector not showing enough printings for commonly reprinted cards'],
    },
    {
      date: '2026-03-05',
      version: '1.16.8',
      changes: ['Fixed incorrect foil flags on Secret Lair foil variant cards (Rainbow Foil, Foil Etched, etc.)'],
    },
    {
      date: '2026-03-05',
      version: '1.16.7',
      changes: ['Updated Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2026-03-04',
      version: '1.16.6',
      changes: [
        'Added Final Fantasy Asia WPN Promo Tokens',
        'Added Chinese Market Alternate Art',
        'Added Tales of Middle-earth Minigames',
        'Added Final Fantasy Scene Box',
      ],
      type: 'data',
    },
    {
      date: '2026-03-04',
      version: '1.16.5',
      changes: [
        'Updated Murders at Karlov Manor Tokens',
        'Updated Promo Pack: Crimson Vow',
        'Updated Promo Pack: Forgotten Realms',
        'Updated Promo Pack: Foundations',
        'Updated Streets of New Capenna Tokens',
      ],
      type: 'data',
    },
    {
      date: '2026-02-27',
      version: '1.16.4',
      changes: [
        'Fixed Home, End, and related keyboard shortcuts not working in the card search field on the Add or Remove Cards page',
      ],
    },
    {
      date: '2026-02-24',
      version: '1.16.3',
      changes: [
        'Added Teenage Mutant Ninja Turtles',
        'Added Teenage Mutant Ninja Turtles Source Material',
        'Added Teenage Mutant Ninja Turtles Variants',
        'Added Teenage Mutant Ninja Turtles Eternal',
        'Added Teenage Mutant Ninja Turtles Tokens',
        'Added Teenage Mutant Ninja Turtles Eternal Tokens',
        'Added Teenage Mutant Ninja Turtles Eternal Front Cards',
        'Updated Bundle Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-02-14',
      version: '1.16.2',
      changes: ['Improved handling of pasted text with extra spaces across all search fields'],
    },
    {
      date: '2026-02-12',
      version: '1.16.1',
      changes: [
        'Updated Promo Pack: Foundations',
        'Updated Promo Pack: March of the Machine',
        'Updated Promo Pack: Modern Horizons 3',
        'Updated Secret Lair Drop Series',
        'Updated Secret Lair Showdown',
        'Updated Store Championship Promos',
        'Updated Media Inserts',
        'Updated WPN Promos',
        'Updated Spotlight Series',
        'Updated MagicFest Promos',
      ],
      type: 'data',
    },
    {
      date: '2026-02-08',
      version: '1.16.0',
      changes: ['Added new cards per page options'],
      type: 'feature',
    },
    {
      date: '2026-02-06',
      version: '1.15.4',
      changes: [
        'Fixed goals with "Count cards from all sets" showing every set with a matching card name instead of just the goal\'s sets',
        'Fixed goal total value being too low when some cards only have foil prices',
        'Fixed goal progress values not matching between card and set views',
      ],
    },
    {
      date: '2026-02-06',
      version: '1.15.3',
      changes: ['Fixed card sort order not matching displayed values when browsing goals with multiple sets'],
    },
    {
      date: '2026-02-05',
      version: '1.15.2',
      changes: ['Fixed set collection value not using foil prices for foil cards on a goal'],
    },
    {
      date: '2026-02-05',
      version: '1.15.1',
      changes: ['Fixed set prices not updating when changing the price type on a goal'],
    },
    {
      date: '2026-02-01',
      version: '1.15.0',
      changes: ['Added option to display 1 or 2 cards per row on mobile in grid view settings'],
      type: 'feature',
    },
    {
      date: '2026-01-27',
      version: '1.14.5',
      changes: ['Added Promo Pack: Modern Horizons 3'],
      type: 'data',
    },
    {
      date: '2026-01-27',
      version: '1.14.4',
      changes: ['Updated Promo Pack: Lorwyn Eclipsed'],
      type: 'data',
    },
    {
      date: '2026-01-27',
      version: '1.14.3',
      changes: ['Updated Secret Lair'],
      type: 'data',
    },
    {
      date: '2026-01-21',
      version: '1.14.2',
      changes: [
        'Fixed goals with "Count cards from all sets" enabled incorrectly including cards that were explicitly excluded',
      ],
    },
    {
      date: '2026-01-21',
      version: '1.14.1',
      changes: ['Fixed collection goal calculations when using specific sets and specific cards in the same goal'],
    },
    {
      date: '2026-01-21',
      version: '1.14.0',
      changes: ['Mass Update button now available when viewing a set with a collection goal selected'],
      type: 'feature',
    },
    {
      date: '2026-01-17',
      version: '1.13.24',
      changes: ['Updated Special Guests'],
      type: 'data',
    },
    {
      date: '2026-01-14',
      version: '1.13.23',
      changes: ['Added Lorwyn Eclipsed and related sets'],
      type: 'data',
    },
    {
      date: '2026-01-08',
      version: '1.13.22',
      changes: ['Added missing convention promos'],
      type: 'data',
    },
    {
      date: '2026-01-08',
      version: '1.13.21',
      changes: ['Added Commander 2011 Launch Party promos'],
      type: 'data',
    },
    {
      date: '2026-01-08',
      version: '1.13.20',
      changes: ['Added missing WPN Promos'],
      type: 'data',
    },
    {
      date: '2026-01-08',
      version: '1.13.19',
      changes: ['Added Spider-Man Art Series'],
      type: 'data',
    },
    {
      date: '2026-01-08',
      version: '1.13.18',
      changes: ['Added missing oversized promos to Release Event Promos, Gateway Promos, and WPN Promos'],
      type: 'data',
    },
    {
      date: '2026-01-01',
      version: '1.13.17',
      changes: ['Added missing Unhinged alternate foils'],
      type: 'data',
    },
    {
      date: '2026-01-01',
      version: '1.13.16',
      changes: ['Added missing Oversized cards to Magic Player Rewards'],
      type: 'data',
    },
    {
      date: '2025-12-31',
      version: '1.13.15',
      changes: [
        "Added Theros Hero's Path and Born of the Gods Hero's Path sets",
        'Added missing cards to Battle the Horde, Defeat a God, Face the Hydra, and Open the Helvault sets',
      ],
      type: 'data',
    },
    {
      date: '2025-12-31',
      version: '1.13.14',
      changes: ['Added Tales of Middle-earth Scene Box'],
      type: 'data',
    },
    {
      date: '2025-12-31',
      version: '1.13.13',
      changes: ['Added missing pagination option'],
    },
    {
      date: '2025-12-30',
      version: '1.13.12',
      changes: ['Fixed bug with goals that only included specific cards in them'],
    },
    {
      date: '2025-12-30',
      version: '1.13.11',
      changes: ['Fixed bug with results pagination in some corner cases'],
    },
    {
      date: '2025-12-29',
      version: '1.13.10',
      changes: ['Added missing MicroProse promo to Media Inserts set'],
      type: 'data',
    },
    {
      date: '2025-12-23',
      version: '1.13.9',
      changes: ['Added Oversized 90s Promos and Oversized League Prizes sets', 'Added missing oversized dungeon cards'],
      type: 'data',
    },
    {
      date: '2025-12-23',
      version: '1.13.8',
      changes: ['Added Vanguard set'],
      type: 'data',
    },
    {
      date: '2025-12-23',
      version: '1.13.7',
      changes: ['Added missing Archenemy scheme cards'],
      type: 'data',
    },
    {
      date: '2025-12-23',
      version: '1.13.6',
      changes: ['Added missing oversized commander cards'],
      type: 'data',
    },
    {
      date: '2025-12-23',
      version: '1.13.5',
      changes: ['Added missing thick stock display commanders'],
      type: 'data',
    },
    {
      date: '2025-12-23',
      version: '1.13.4',
      changes: ['Added missing planes for Planechase and Planechase 2012 Edition', 'Added Secret Lair Showcase Planes'],
      type: 'data',
    },
    {
      date: '2025-12-18',
      version: '1.13.3',
      changes: ['Added Avatar Art Series cards'],
      type: 'data',
    },
    {
      date: '2025-12-18',
      version: '1.13.2',
      changes: ['Fixed Price column showing foil prices when Foil column is visible'],
    },
    {
      date: '2025-12-18',
      version: '1.13.1',
      changes: ['Added "How do I create goals?" tutorial to the FAQ page'],
    },
    {
      date: '2025-12-17',
      version: '1.13.0',
      changes: [
        'Added "Hide collection value from others" privacy setting in Account page',
        'When enabled, hides collection value, set values, cost to complete, Value and Cost to Complete table columns, and "Buy missing cards" buttons from public viewers and share link users',
      ],
    },
    {
      date: '2025-12-17',
      version: '1.12.0',
      changes: ['Added separate Foil Price column to card table view with TCGPlayer link support'],
    },
    {
      date: '2025-12-17',
      version: '1.11.0',
      changes: ['Added Roadmap page to track development progress'],
    },
    {
      date: '2025-12-17',
      version: '1.10.0',
      changes: ['Added ability for quantity selectors to multiselect'],
    },
    {
      date: '2025-12-14',
      version: '1.9.13',
      changes: ['Updated Secret Lair Showdown'],
      type: 'data',
    },
    {
      date: '2025-12-14',
      version: '1.9.12',
      changes: ['Updated Media Inserts'],
      type: 'data',
    },
    {
      date: '2025-12-14',
      version: '1.9.11',
      changes: ['Updated Happy Holidays cards'],
      type: 'data',
    },
    {
      date: '2025-12-14',
      version: '1.9.10',
      changes: ['Updated Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2025-12-14',
      version: '1.9.9',
      changes: ['Added Avatar prerelease promos'],
      type: 'data',
    },
    {
      date: '2025-12-14',
      version: '1.9.8',
      changes: ['Added missing Substitute Cards'],
      type: 'data',
    },
    {
      date: '2025-12-13',
      version: '1.9.7',
      changes: ['Added 133 missing Front Face cards', 'Made Front Face card names consistent'],
      type: 'data',
    },
    {
      date: '2025-12-08',
      version: '1.9.6',
      changes: ['Added Chocobo Track Foils to Final Fantasy Variants'],
      type: 'data',
    },
    {
      date: '2025-11-20',
      version: '1.9.5',
      changes: ['Added Art Series cards'],
      type: 'data',
    },
    {
      date: '2025-11-19',
      version: '1.9.4',
      changes: [
        'Added Secret Lair: An Encyclopedia of Magic and its variants',
        'Updated Secret Lair Drop Series',
        'Updated Final Fantasy Commander Variants',
      ],
      type: 'data',
    },
    {
      date: '2025-11-18',
      version: '1.9.3',
      changes: ['Fixed goal descriptions not clearing when user removes all text'],
    },
    {
      date: '2025-11-13',
      version: '1.9.2',
      changes: [
        'Updated over 90,000 cards with latest Scryfall data including oracle text changes',
        'Updated MTG CB Collector Numbers for aggregate sets',
        'Fixed collector number sorting to use proper numerical order instead of alphabetical',
      ],
    },
    {
      date: '2025-11-11',
      version: '1.9.1',
      changes: ['Added Avatar: The Last Airbender and all related subsets'],
      type: 'data',
    },
    {
      date: '2025-11-05',
      version: '1.9.0',
      changes: [
        'Added draft cube variant setting to choose between Standard (4/4/1/1) and Two-Uncommon (4/2/1/1) configurations. You can now select your preferred draft cube style in Account Settings, which affects cost calculations and TCGPlayer purchase recommendations.',
      ],
    },
    {
      date: '2025-11-04',
      version: '1.8.5',
      changes: [
        'Made login, password reset, and account recovery case-insensitive for usernames and emails. (Legacy accounts whose users intentionally relied on case sensitivity for differentiation still work as expected with appropriate casing. There are only 9 of you, but your accounts matter too!)',
      ],
    },
    {
      date: '2025-11-04',
      version: '1.8.4',
      changes: ['Improved performance of searching by card name by 9x'],
    },
    {
      date: '2025-11-03',
      version: '1.8.3',
      changes: ['Fixed cost to complete showing $0.00 in table view when viewing goals'],
    },
    {
      date: '2025-11-01',
      version: '1.8.2',
      changes: [
        'Fixed card images and names to support right-click and open in new tabs',
        'Fixed Jump to Set menu options to support right-click and modifier keys',
        'Fixed card price menu to navigate to collection pages when in collection context',
      ],
    },
    {
      date: '2025-11-01',
      version: '1.8.1',
      changes: ['Improved reliability of updating card quantities on slower connections'],
    },
    {
      date: '2025-10-31',
      version: '1.8.0',
      changes: ['Added Collection History page showing your last 100 collection updates'],
    },
    {
      date: '2025-10-30',
      version: '1.7.1',
      changes: ["Added Marvel's Spider-Man Prerelease Promos", 'Updated Secret Lair Drop Series'],
      type: 'data',
    },
    {
      date: '2025-10-29',
      version: '1.7.0',
      changes: ['Added ability to assign cards to locations directly from the Add or Remove Cards page'],
    },
    {
      date: '2025-10-29',
      version: '1.6.2',
      changes: ['Added ability to override foil restrictions when assigning cards to locations'],
    },
    {
      date: '2025-10-29',
      version: '1.6.1',
      changes: ['Fixed performance issue when updating card locations in bulk in set mode'],
    },
    {
      date: '2025-10-29',
      version: '1.6.0',
      changes: ['Added location value display showing the total value of cards stored at each location'],
    },
    {
      date: '2025-10-28',
      version: '1.5.1',
      changes: [
        'Fixed an issue where cards sorted by release date in goals would sometimes appear in unexpected positions',
      ],
    },
    {
      date: '2025-10-28',
      version: '1.5.0',
      changes: ['Added optional labeled navigation arrows for set pages in Classic Settings'],
    },
    {
      date: '2025-10-28',
      version: '1.4.2',
      changes: ['Improved accuracy of Buy missing cards purchase recommendations'],
    },
    {
      date: '2025-10-24',
      version: '1.4.1',
      changes: ['Added quick ownership filter to easily show only owned cards or missing cards in your collection'],
    },
    {
      date: '2025-10-24',
      version: '1.4.0',
      changes: [
        'Added table export feature - copy table data to clipboard or download as CSV from any card or set table',
      ],
    },
    {
      date: '2025-10-23',
      version: '1.3.4',
      changes: [
        'Added ability to override disabled quantity fields on Add or Remove Cards page - click disabled fields to enable editing when card data is incorrect',
        'Improved Add or Remove Cards page to automatically default to foil quantity when card is foil-only',
      ],
    },
    {
      date: '2025-10-21',
      version: '1.3.3',
      changes: [
        'Added quick sort controls to pagination area - sort options were previously only at the bottom of the sidebar, now also available in the center of the page for easier access',
      ],
    },
    {
      date: '2025-10-21',
      version: '1.3.2',
      changes: [
        'Fixed collection-specific search filters appearing when browsing without a collection context',
        'Fixed search description text incorrectly showing goal and location information outside of collection pages',
        'Fixed sort dropdown showing invalid values when switching from collection to browse pages',
        'Fixed an inconsistency with remembering which view (Cards/Sets) was last used in collection vs. browse contexts',
      ],
    },
    {
      date: '2025-10-21',
      version: '1.3.1',
      changes: ['Fixed search filters persisting between different user accounts when logging in or out'],
    },
    {
      date: '2025-10-20',
      version: '1.3.0',
      changes: [
        'Added Classic Settings section with Red/Green Table Rows option - table rows now color based on card quantity (red for none, bright green for 1-3, dark green for 4+)',
        'Improved card preview in tables to only appear when hovering over card names, not entire cells',
        'Card preview now appears below text and intelligently positions above when near bottom of screen',
        'Fixed Custom CSV card imports that would fail in certain cases',
      ],
    },
    {
      date: '2025-10-20',
      version: '1.2.2',
      changes: ['Fixed settings menus to scroll properly on small screens instead of extending beyond the viewport'],
    },
    {
      date: '2025-10-20',
      version: '1.2.1',
      changes: [
        'Changed Quick Search and Jump to Set to clear old filters and provide clean search results -- this just feels better for the quick action buttons at the top of the page. If you like the sticky behavior, just browse sets normally and your form will still remember the current search until you reset it.',
      ],
    },
    {
      date: '2025-10-20',
      version: '1.2.0',
      changes: [
        'Added optional quick access icon in header for Add or Remove Cards page (disabled by default, enable in Account Settings)',
      ],
    },
    {
      date: '2025-10-20',
      version: '1.1.1',
      changes: ['Fixed a rare race condition when managing your collection in table view on slower connections'],
    },
    {
      date: '2025-10-19',
      version: '1.1.0',
      changes: ['Added Quick Search button in header for fast card name searches from anywhere in the app'],
    },
    {
      date: '2025-10-18',
      version: '1.0.4',
      changes: ['Improved empty search results display with helpful message and reset button'],
    },
    {
      date: '2025-10-18',
      version: '1.0.3',
      changes: [
        'Fixed preferences to persist across browser sessions - your Cards/Sets view toggle, sort options, hide duplicate printings, and subset display settings now remember your choices even after closing the browser',
        'Search filters (name, colors, types, sets, etc.) continue to persist until you close the browser tab, allowing you to refresh the page or browse sets without losing your search',
        'Reset Search button now clears search filters while preserving your preferred view settings',
        'Moved Add or Remove Cards to the main navigation menu for easier access',
      ],
    },
    {
      date: '2025-10-15',
      version: '1.0.2',
      changes: ['Fixed Jump to Set menu not working correctly when used from the Add or Remove Cards page'],
    },
    {
      date: '2025-10-15',
      version: '1.0.1',
      changes: [
        'Improved Add or Remove Cards page by moving form controls above the card image for easier access',
        'Added helpful notes to login and password recovery forms clarifying that usernames, emails, and passwords are case-sensitive',
        'Improved Jump to Set menu to prioritize main sets over variant and subset releases in search results',
      ],
    },
    {
      date: '2025-10-15',
      version: '1.0.0',
      changes: [
        'Officially released the new MTG CB! 🎉',
        'Special thanks to my Patrons for helping with testing and feedback during the beta.',
      ],
    },
    {
      date: '2025-10-14',
      version: '0.147.6',
      changes: [
        "Added info icons to Quick Win cards on home page explaining that results only show sets you've started collecting",
        'Fixed home statistics to refresh automatically when collection is updated',
      ],
    },
    {
      date: '2025-10-14',
      version: '0.147.5',
      changes: ['Improved accuracy of goal cost to complete calculations in some corner cases'],
    },
    {
      date: '2025-10-13',
      version: '0.147.4',
      changes: ['Fixed stale goal information briefly appearing when navigating between different collection goals'],
    },
    {
      date: '2025-10-13',
      version: '0.147.3',
      changes: ['Fixed loading issue on goals page on first load'],
    },
    {
      date: '2025-10-09',
      version: '0.147.2',
      changes: [
        'Simplified import results display to show only total, successful, and failed row counts',
        'Fixed home page statistics to refresh automatically after importing collections',
      ],
    },
    {
      date: '2025-10-08',
      version: '0.147.1',
      changes: [
        'Added button to proceed with real import after completing a dry run preview',
        'Fixed import errors that could occur with certain file formats',
      ],
    },
    {
      date: '2025-10-07',
      version: '0.147.0',
      changes: [
        'Added ability to override finish restrictions when card data is incorrect - click disabled foil/non-foil quantity fields to enable editing if you have cards in that finish',
      ],
    },
    {
      date: '2025-10-07',
      version: '0.146.1',
      changes: [
        'Improved dropdown styling consistency across autocomplete components',
        'Improved mobile layout for account settings page with better spacing',
        'Improved mobile layout for Patreon section buttons',
        'Updated Join Patreon button to use Patreon brand colors',
      ],
    },
    {
      date: '2025-10-07',
      version: '0.146.0',
      changes: [
        'Added card layout filter to browse page and goals - search by layout types like split, transform, adventure, and more',
        'Added visual checkmark to included filter options for better clarity',
      ],
    },
    {
      date: '2025-10-07',
      version: '0.145.0',
      changes: [
        'Current and past Mythic Rare Patreon supporters can now create custom cards with any Magic card art and color frame to represent themselves on the Patrons page',
      ],
    },
    {
      date: '2025-10-06',
      version: '0.144.0',
      changes: [
        'Added Patreon integration - link your Patreon account in account settings',
        'Added new Patrons page showing supporter tiers and public supporters list',
        'Supporters can choose to display their name publicly on the Patrons page',
      ],
    },
    {
      date: '2025-10-05',
      version: '0.143.3',
      changes: [
        'Goals now cache for 60 seconds in the main goals page (you can always hard-refresh to force a reload)',
      ],
    },
    {
      date: '2025-10-05',
      version: '0.143.2',
      changes: ['Added character limits to all form inputs to prevent exceeding API limits'],
    },
    {
      date: '2025-10-05',
      version: '0.143.1',
      changes: ['Fixed table view scroll performance when viewing collections with goals selected'],
    },
    {
      date: '2025-10-05',
      version: '0.143.0',
      changes: [
        'Added mass update feature to collection search pages for bulk quantity changes by rarity -- was previously only in the set page',
        'Moved mass edit buttons for quantities and locations to a new sub-menu',
      ],
    },
    {
      date: '2025-10-05',
      version: '0.142.1',
      changes: ['Fixed info icons to use click instead of hover for better mobile support'],
    },
    {
      date: '2025-10-05',
      version: '0.142.0',
      changes: [
        'Added instant goal loading with smart caching - goals now load immediately from cache while refreshing in background, prioritizing uncached goals first',
      ],
    },
    {
      date: '2025-10-02',
      version: '0.141.1',
      changes: ['Fixed import page state not clearing when switching between formats or uploading different files'],
    },
    {
      date: '2025-10-02',
      version: '0.141.0',
      changes: ['Added guidance for foil column values in custom CSV import'],
    },
    {
      date: '2025-10-02',
      version: '0.140.0',
      changes: ['Added chunked import with progress bar to prevent timeouts on large collections'],
    },
    {
      date: '2025-10-02',
      version: '0.139.2',
      changes: ['Fixed foil-only prices not being clickable like other prices'],
    },
    {
      date: '2025-10-01',
      version: '0.139.1',
      changes: ['Fixed goal contributions popup to only show relevant finish types in table view'],
    },
    {
      date: '2025-10-01',
      version: '0.139.0',
      changes: ['Added option to count cards from all sets when using a goal for collecting cards from specific sets'],
    },
    {
      date: '2025-09-30',
      version: '0.138.0',
      changes: [
        'Fixed dates displaying incorrectly for users in different timezones',
        'Added automatic whitespace trimming to all form text inputs',
      ],
    },
    {
      date: '2025-09-30',
      version: '0.137.0',
      changes: ['Added closest normal set to statistics on home page'],
    },
    {
      date: '2025-09-29',
      version: '0.136.0',
      changes: [
        'Added flexible finishes option for goals that need both regular and foil cards',
        'Improved purchase flow for goals by fixing chunking logic and showing card counts',
      ],
    },
    {
      date: '2025-09-29',
      version: '0.135.1',
      changes: ['Fixed goal purchase button to correctly show cards when only foils are needed'],
    },
    {
      date: '2025-09-28',
      version: '0.135.0',
      changes: ['Added ability to mass edit card locations from search results'],
    },
    {
      date: '2025-09-27',
      version: '0.134.1',
      changes: [
        'Improved spacing between mana symbols on card detail pages for better readability',
        'Extended home page backgrounds to full viewport width for better visual impact',
        'Added Reserved List indicator with info tooltip on card detail pages',
      ],
    },
    {
      date: '2025-09-27',
      version: '0.134.0',
      changes: ['Reserved List cards can now be included or excluded in goals and searches'],
    },
    {
      date: '2025-09-27',
      version: '0.133.3',
      changes: ['Fixed cards from previous set briefly appearing when navigating between collection sets'],
    },
    {
      date: '2025-09-27',
      version: '0.133.2',
      changes: ['Fixed Jump to Set navigation to respect current collection context'],
    },
    {
      date: '2025-09-27',
      version: '0.133.1',
      changes: ['Fixed styling and visual appearance of Jump to Set dropdown menu'],
    },
    {
      date: '2025-09-27',
      version: '0.133.0',
      changes: ['Added "Jump to Set" quick navigation in header for fast access to any set'],
    },
    {
      date: '2025-09-25',
      version: '0.132.4',
      changes: ['Hide duplicate printings option is now hidden when a collection goal is selected'],
    },
    {
      date: '2025-09-25',
      version: '0.132.3',
      changes: ['Fixed missing TCGPlayer foil warnings for large collection goal purchases'],
    },
    {
      date: '2025-09-25',
      version: '0.132.2',
      changes: [
        'Added reminders to uncheck the foil option on TCGPlayer when bulk buying normal cards for collection goals',
      ],
    },
    {
      date: '2025-09-25',
      version: '0.132.1',
      changes: ['Fixed how some goals count progress toward completion for better accuracy'],
    },
    {
      date: '2025-09-25',
      version: '0.132.0',
      changes: ['Added purchase buttons to individual set pages for easy buying of missing cards or complete sets'],
    },
    {
      date: '2025-09-25',
      version: '0.131.1',
      changes: ['Fixed spacing above bottom pagination on mobile browse and collection pages'],
    },
    {
      date: '2025-09-25',
      version: '0.131.0',
      changes: [
        'Improved purchase experience for large collection goals with faster loading and better progress tracking',
      ],
    },
    {
      date: '2025-09-25',
      version: '0.130.3',
      changes: ['Updated set purchase button text for better clarity'],
    },
    {
      date: '2025-09-25',
      version: '0.130.2',
      changes: [
        'Improved pagination layout on Goals and Locations pages - bottom pagination now only shows on mobile',
        'Adjusted spacing between content and pagination controls for better visual hierarchy',
      ],
    },
    {
      date: '2025-09-25',
      version: '0.130.1',
      changes: ['Fixed spacing between sets grid and pagination controls for better visual consistency'],
    },
    {
      date: '2025-09-25',
      version: '0.130.0',
      changes: [
        'Added pagination controls at the bottom of browse and collection pages for easier navigation',
        'Fixed spacing between sets list and bottom pagination on collection pages',
      ],
    },
    {
      date: '2025-09-24',
      version: '0.129.7',
      changes: [
        'Improved Iconic Impact game text input to disable autocorrect for better typing experience',
        'Added note that Iconic Impact game works best with a physical keyboard',
      ],
    },
    {
      date: '2025-09-24',
      version: '0.129.6',
      changes: ['Fixed Goals menu item to show as active when on create or edit goal pages'],
    },
    {
      date: '2025-09-24',
      version: '0.129.5',
      changes: [
        'Fixed Iconic Impact game speed to run consistently on all devices regardless of screen refresh rate -- if only we still had turbo buttons on our PCs',
      ],
    },
    {
      date: '2025-09-24',
      version: '0.129.4',
      changes: ['Improved layout on tablet devices for better usability'],
    },
    {
      date: '2025-09-24',
      version: '0.129.3',
      changes: ['Fixed set name column width in card tables for better readability on mobile devices'],
    },
    {
      date: '2025-09-24',
      version: '0.129.2',
      changes: ['Fixed table view to hide "Add card to location" button for cards with no quantity'],
    },
    {
      date: '2025-09-24',
      version: '0.129.1',
      changes: ['Fixed display of colorless Phyrexian mana symbols in card tables'],
    },
    {
      date: '2025-09-24',
      version: '0.129.0',
      changes: ['Added inline save indicators to quantity selectors showing progress and completion'],
    },
    {
      date: '2025-09-24',
      version: '0.128.1',
      changes: ['Fixed card selector flickering when adding specific cards to goals'],
    },
    {
      date: '2025-09-23',
      version: '0.128.0',
      changes: [
        'Improved grid view for shared collections by showing disabled quantity selectors instead of plain text',
      ],
    },
    {
      date: '2025-09-23',
      version: '0.127.0',
      changes: ['Improved location features by hiding "Add card to location" button when no locations exist'],
    },
    {
      date: '2025-09-23',
      version: '0.126.2',
      changes: ['Fixed quantity selector border alignment in collection table view'],
    },
    {
      date: '2025-09-23',
      version: '0.126.1',
      changes: ['Fixed breadcrumb navigation consistency across collection pages'],
    },
    {
      date: '2025-09-23',
      version: '0.126.0',
      changes: ['Added "Parent" link on subset pages to quickly navigate to parent set'],
    },
    {
      date: '2025-09-22',
      version: '0.125.4',
      changes: ['Fixed tooltip positioning for edited dates on Goals and Locations pages'],
    },
    {
      date: '2025-09-22',
      version: '0.125.3',
      changes: ['Fixed layout shift when viewing collection sets as "Part of collection" text loads'],
    },
    {
      date: '2025-09-22',
      version: '0.125.2',
      changes: ['Fixed pagination "Showing X-X of X cards" text wrapping to two lines on wider screens'],
    },
    {
      date: '2025-09-22',
      version: '0.125.1',
      changes: ['Fixed social media preview images to handle long card names and usernames properly'],
    },
    {
      date: '2025-09-22',
      version: '0.125.0',
      changes: [
        'Added context menu to card prices with options to view card page or buy on TCGPlayer',
        'Made info icon on fallback prices clickable to show explanation popover',
        'Removed hover tooltips from card prices for cleaner interaction',
      ],
    },
    {
      date: '2025-09-22',
      version: '0.124.5',
      changes: [
        'Fixed Other Printings table to show foil prices for foil-only cards',
        'Improved price display in Other Printings to show best available price when preferred type is unavailable',
      ],
    },
    {
      date: '2025-09-21',
      version: '0.124.4',
      changes: [
        'Fixed welcome message flicker for new users on homepage',
        'Improved database performance for some queries by 30x-170x.',
      ],
    },
    {
      date: '2025-09-21',
      version: '0.124.3',
      changes: ['Fixed error flash when deleting locations and goals from their edit pages'],
    },
    {
      date: '2025-09-20',
      version: '0.124.2',
      changes: ['Miscellaneous typo fixes and interface tidying'],
    },
    {
      date: '2025-09-20',
      version: '0.124.1',
      changes: ['Fixed Iconic Impact Skip Set button animation to properly show failure effects'],
    },
    {
      date: '2025-09-20',
      version: '0.124.0',
      changes: ['Added wave-based checkpoint system and in-game HUD to Iconic Impact game'],
    },
    {
      date: '2025-09-19',
      version: '0.123.1',
      changes: ['Fixed Iconic Impact bad mode win display showing incorrect set count'],
    },
    {
      date: '2025-09-19',
      version: '0.123.0',
      changes: ['Added statistics tracking, game modes, and skip button to Iconic Impact game'],
    },
    {
      date: '2025-09-19',
      version: '0.122.1',
      changes: ['Fixed Iconic Impact hint system for small set names and improved progressive reveal logic'],
    },
    {
      date: '2025-09-19',
      version: '0.122.0',
      changes: ['Improved Iconic Impact game performance and fixed display issues'],
    },
    {
      date: '2025-09-18',
      version: '0.121.0',
      changes: ['Added Iconic Impact game - a typing game to learn Magic: The Gathering set icons'],
    },
    {
      date: '2025-09-18',
      version: '0.120.1',
      changes: ['Fixed autocorrect and spellcheck behavior on search fields and authentication forms'],
    },
    {
      date: '2025-09-18',
      version: '0.120.0',
      changes: ['Added reset search link to "Set not found" message in browse and collection pages'],
    },
    {
      date: '2025-09-18',
      version: '0.119.1',
      changes: ['Fixed home page infinite loading spinner when database is unavailable'],
    },
    {
      date: '2025-09-18',
      version: '0.119.0',
      changes: ['Added customizable style settings for progress bars and set icons in account page'],
    },
    {
      date: '2025-09-15',
      version: '0.118.3',
      changes: ['Improved home page loading skeleton to prevent layout shift'],
    },
    {
      date: '2025-09-15',
      version: '0.118.2',
      changes: ['Made header title link to home page'],
    },
    {
      date: '2025-09-15',
      version: '0.118.1',
      changes: ['Improved homepage formatting'],
    },
    {
      date: '2025-09-14',
      version: '0.118.0',
      changes: [
        'Added Resources section to sidenav with News, FAQ, Contact, Binder Templates, Draft Helper, and Draft Cubes pages',
      ],
    },
    {
      date: '2025-09-13',
      version: '0.117.5',
      changes: ['Fixed search form visibility and selectors on shared collection pages'],
    },
    {
      date: '2025-09-13',
      version: '0.117.4',
      changes: ['Fixed search form not showing on shared collection pages'],
    },
    {
      date: '2025-09-13',
      version: '0.117.3',
      changes: ['Fixed several bugs with goals for collecting all printings of specific cards'],
    },
    {
      date: '2025-09-13',
      version: '0.117.2',
      changes: ['Changed default "Cards per row (desktop only)" setting to auto for responsive layout'],
    },
    {
      date: '2025-09-13',
      version: '0.117.1',
      changes: ['Fixed goal striping background to display consistently across all table cells including card names'],
    },
    {
      date: '2025-09-13',
      version: '0.117.0',
      changes: [
        'Improved goal contribution tooltips with click-to-open info icons, scrollable content, and better mobile support',
      ],
    },
    {
      date: '2025-09-13',
      version: '0.116.1',
      changes: [
        'Fixed collection table view card links to navigate to collection-specific card pages instead of browse pages',
      ],
    },
    {
      date: '2025-09-12',
      version: '0.116.0',
      changes: [
        'Added snazzy new home page dashboard upon login with statistics and charts',
        'Redirect users to their personalized dashboard after login or registration',
      ],
    },
    {
      date: '2025-09-11',
      version: '0.115.2',
      changes: ['Optimized goals page to load incrementally, reducing server load and improving performance'],
    },
    {
      date: '2025-09-10',
      version: '0.115.1',
      changes: ['Fixed performance issue causing page slowdowns when browsing collections'],
    },
    {
      date: '2025-09-10',
      version: '0.115.0',
      changes: ['Added a loading indicator and auto-retries for goal compilation status'],
    },
    {
      date: '2025-09-04',
      version: '0.114.0',
      changes: [
        'Improved goal loading experience with compilation status modal that explains the optimization process',
      ],
    },
    {
      date: '2025-09-03',
      version: '0.113.7',
      changes: [
        'Improved rendering of costs to complete for goals',
        'Improved goal calculation performance during load tests by another 4x',
      ],
    },
    {
      date: '2025-09-02',
      version: '0.113.6',
      changes: ['Hide "Show bad data" toggle when viewing goal-filtered collections'],
    },
    {
      date: '2025-09-02',
      version: '0.113.5',
      changes: ['Fixed collection sorting bug where quantity-based sort options would revert to release date'],
    },
    {
      date: '2025-09-01',
      version: '0.113.4',
      changes: ['Improved footer layout and prevented layout shift during page load'],
    },
    {
      date: '2025-09-01',
      version: '0.113.3',
      changes: ['Improved notifications to be less spammy when updating card quantities'],
    },
    {
      date: '2025-09-01',
      version: '0.113.2',
      changes: ['Improved card table column ordering for better viewing experience'],
    },
    {
      date: '2025-08-23',
      version: '0.113.1',
      changes: ['Improved goal calculation performance by 10x.'],
    },
    {
      date: '2025-08-18',
      version: '0.113.0',
      changes: ['Added confetti celebration animation when completing 100% of a set collection'],
    },
    {
      date: '2025-08-17',
      version: '0.112.0',
      changes: ['Added OpenGraph social preview images for collection pages'],
    },
    {
      date: '2025-08-17',
      version: '0.111.0',
      changes: [
        'Added progress bar style toggle for set collections (radial vs linear)',
        'Linear progress bars now display below set icons with cleaner layout',
        'Changed default progress bar style to linear for better visual hierarchy',
      ],
    },
    {
      date: '2025-08-17',
      version: '0.110.0',
      changes: [
        'Added expandable "Complete This Set" section for purchase options in set grid views',
        'Added settings to control default expansion state (collapsed/expanded)',
      ],
    },
    {
      date: '2025-08-14',
      version: '0.109.0',
      changes: ['Completed new price updater system', 'Added price update timestamp display on card detail pages'],
    },
    {
      date: '2025-08-13',
      version: '0.108.5',
      changes: ['Improved set tables on mobile'],
    },
    {
      date: '2025-08-13',
      version: '0.108.4',
      changes: ['Fixed alternating row colors in virtualized tables'],
    },
    {
      date: '2025-08-13',
      version: '0.108.3',
      changes: ['Improved home page layout on mobile devices'],
    },
    {
      date: '2025-08-13',
      version: '0.108.2',
      changes: ['Fixed search summary not displaying quantity stat filters'],
    },
    {
      date: '2025-08-13',
      version: '0.108.1',
      changes: ['Fixed flashing when updating card quantities on set collection pages'],
    },
    {
      date: '2025-08-13',
      version: '0.108.0',
      changes: [
        'Added search descriptions showing active filters below pagination in browse and collection pages',
        'Moved reset search button to the top of the search form for better visibility',
      ],
    },
    {
      date: '2025-08-13',
      version: '0.107.4',
      changes: ['Removed autofocus that was disruptive on mobile'],
    },
    {
      date: '2025-08-13',
      version: '0.107.3',
      changes: ['Fixed issue with sorting sets by release date'],
    },
    {
      date: '2025-08-13',
      version: '0.107.2',
      changes: ['Fixed stat filters not syncing visually when using quantity quick selectors'],
    },
    {
      date: '2025-08-13',
      version: '0.107.1',
      changes: ['Fixed Reset Search button not clearing stat filters visually in the search form'],
    },
    {
      date: '2025-08-13',
      version: '0.107.0',
      changes: [
        "Made card locations visible when viewing other users' collections in both table and grid views",
        'Changed price tooltips to appear above prices instead of below for better visibility',
      ],
    },
    {
      date: '2025-08-12',
      version: '0.106.0',
      changes: ['Added smart prefetching for next page of results to improve pagination performance'],
    },
    {
      date: '2025-08-12',
      version: '0.105.2',
      changes: [
        "Improved collection goals summary calculation performance (when viewing one or more goal's summaries) by 73%",
      ],
    },
    {
      date: '2025-08-12',
      version: '0.105.1',
      changes: ['Improved collection goal performance (when viewing a list of cards) by 83%'],
    },
    {
      date: '2025-08-11',
      version: '0.105.0',
      changes: [
        'Added delete button to Goals and Locations edit pages for easier deletion without returning to list view',
      ],
    },
    {
      date: '2025-08-11',
      version: '0.104.4',
      changes: [
        'Added "Back to Top" button when viewing sets in collection pages for easier navigation',
        'Improved spacing between content and navigation buttons for better visual clarity',
      ],
    },
    {
      date: '2025-08-11',
      version: '0.104.3',
      changes: ['Fixed table column alignment issue where prices appeared under the wrong header when browsing cards'],
    },
    {
      date: '2025-08-11',
      version: '0.104.2',
      changes: ['Made Beta Test Environment banner dismissable for the current session'],
    },
    {
      date: '2025-08-10',
      version: '0.104.1',
      changes: ['Fixed Share button to only show for logged-in users viewing their own collection'],
    },
    {
      date: '2025-08-10',
      version: '0.104.0',
      changes: [
        'Added private collection sharing with shortened, anonymous URLs that hide user IDs',
        'Fixed all collection navigation links to maintain privacy when viewing shared collections',
        'Improved shared collection banner visibility and detection for token-based URLs',
      ],
    },
    {
      date: '2025-08-10',
      version: '0.103.0',
      changes: [
        'Added site-wide footer with copyright, terms and privacy, and contact information',
        'Created Terms and Privacy page with user-friendly TL;DR section and full legal text',
        'Added terms agreement notices to login and signup forms',
        'Implemented spam-resistant email contact link in footer',
      ],
    },
    {
      date: '2025-08-09',
      version: '0.102.1',
      changes: [
        'Fixed card visibility issue in aggregate sets like Secret Lair Drop Series where cards would be invisible despite data being loaded',
        'Improved navigation transitions to prevent showing stale cards when switching between sets',
      ],
    },
    {
      date: '2025-08-08',
      version: '0.102.0',
      changes: ['Added home page with platform statistics, feature showcase, and collection highlights'],
    },
    {
      date: '2025-08-07',
      version: '0.101.0',
      changes: [
        'Added private share links feature - generate secure links to share private collections',
        'Enhanced privacy controls with visual access summary showing who can view collections',
        'Implemented share link manager with expiration options (1 day to permanent)',
        'Added invalid/expired share link detection with clear error messaging',
        'Updated share modal with dual options: make public or generate private share link',
        'Share links persist for browser session and properly handle UTC timestamps',
      ],
    },
    {
      date: '2025-08-06',
      version: '0.100.0',
      changes: ['Added contextual autofocus to Card Name and Set Name fields in browse search form'],
    },
    {
      date: '2025-08-06',
      version: '0.99.0',
      changes: [
        'Added price settings section to Account page allowing users to configure how prices are displayed throughout the application',
        'Created separate Privacy section with auto-save toggle for collection visibility',
        'Reorganized Account page sections for better logical flow: Profile, Password, Privacy, Price Settings',
      ],
    },
    {
      date: '2025-08-06',
      version: '0.98.1',
      changes: ['Added delete account functionality with confirmation dialog and proper cleanup'],
    },
    {
      date: '2025-08-06',
      version: '0.98.0',
      changes: ['Added individual card detail pages accessible by clicking on any card'],
    },
    {
      date: '2025-08-06',
      version: '0.97.1',
      changes: ['Search Options in sidenav now automatically expand when navigating to Browse or Collection pages'],
    },
    {
      date: '2025-08-05',
      version: '0.97.0',
      changes: [
        'Added dedicated card detail pages for both browse and collection contexts',
        'Implemented context-aware navigation - cards clicked in collections stay in collection context',
        'Created compact "Other Printings" table with single-letter rarity codes and inline foil prices',
        'Added collection management features to card pages including quantity editing and location tracking',
        'Integrated goal progress indicators showing cards needed for collection goals',
        'Fixed nested anchor tag hydration error in card links',
        'Extracted reusable card components for better code maintainability',
      ],
    },
    {
      date: '2025-08-05',
      version: '0.96.0',
      changes: [
        'Added collection sharing feature with privacy controls, copy-to-clipboard functionality, and option to share current view with filters',
        'Improved mobile button layout with buttons below pagination',
        'Reduced button spacing for better visual consistency',
        'Fixed modal dialog styling consistency across the app',
      ],
    },
    {
      date: '2025-08-02',
      version: '0.90.0',
      changes: [
        'Added support for nested locations',
        'Added changelog page to track version history -- older history can be seen in GitHub.',
      ],
    },
  ],
};

export interface ChangeItem {
  text: string;
  children: ChangeItem[];
}

// Turns ['Line', ['Sub 1', 'Sub 2']] into one item with two children.
// A nested array with no line before it gets an empty parent line.
export const groupChanges = (changes: Change[]): ChangeItem[] => {
  const items: ChangeItem[] = [];
  for (const change of changes) {
    if (typeof change === 'string') {
      items.push({ text: change, children: [] });
    } else if (items.length > 0) {
      items[items.length - 1].children.push(...groupChanges(change));
    } else {
      items.push({ text: '', children: groupChanges(change) });
    }
  }
  return items;
};

export const getLatestRelease = (): { date: string; version: string } | null => {
  if (changelogData.releases.length === 0) {
    return null;
  }
  const latest = changelogData.releases[0];
  return {
    date: latest.date,
    version: latest.version,
  };
};

export default changelogData;
