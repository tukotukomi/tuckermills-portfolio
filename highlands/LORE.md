# Hearth & Highlands — lore and naming guide

The game is a hex-island trading and building game. Its rules follow the familiar
settle-trade-build family, but **every name, card, picture and tune is our own**,
drawn from the history of the Scots and Ulster Scots ("Scotch-Irish"): the Highlands
and Hebrides, the Anglo-Scottish Border, the short sea crossing to Ulster, and the
later voyage to the Appalachian back country.

Never use another game's name, expansion names, card names, card text or art. Code
keys (`timber`, `croft`, `knight`, ...) are plain words; players only ever see the
names below (from the language files).

## Historical grounding (what each theme rests on)

| Theme | History it draws on |
|---|---|
| The **Reiver** (the robber) | The Border reivers raided both sides of the Anglo-Scottish border from the late 13th to the early 17th century, lifting cattle and goods. A protection payment to them was "black mail" (Scots *mail* = rent or payment); Scotland made paying it a capital crime in 1567. "Border reiver" as a phrase is Walter Scott's (*Minstrelsy of the Scottish Border*). |
| **Black Rent** / **Blackmail** cards | The same protection-rent idea: every player must pay you. |
| **Towers** (cities) and **Barmkins** (city walls) | Border tower houses and smaller *peel* towers (mid-14th century to about 1600), and the *barmkin*, the walled yard round them. A 1535 Act of James V told landed men on the Border to build "a sufficient barmkin". Small farmers built *bastle* houses: thick walls, cattle on the ground floor. |
| **Crofts** (settlements) | Small Highland holdings; blackhouses with dry-stone walls and turf-and-thatch roofs. |
| **Drove roads** (roads) | Cattle were walked along drove roads to the great trysts (fairs) at Crieff and later Falkirk. |
| **Birlinns** (ships) | The birlinn, a Hebridean oar-and-sail galley descended from the Viking longship, ruled West Highland waters for about four centuries, into the 1600s. The Lords of the Isles kept the largest fleet in the Hebrides, and birlinns carried Highland fighters across to Ireland. |
| **Kern → Redshank → Galloglass** (knight levels) | *Kern*: Irish light foot soldiers. *Redshanks*: Highland mercenaries hired for Irish wars (the name is said to come from their bare legs). *Galloglass* (*gallóglaigh*, "foreign warriors"): elite heavily armed fighters from the Hebrides (*Innse Gall*) who served Irish lords from about the mid-1200s. |
| **The Longships** (the barbarians) | Norse raids on the Hebrides and Ireland, starting with Iona in 795. The raiders' fleet sails up the track until it lands. |
| **The Black Birlinn** (the pirate) | A rogue galley of the Isles. |
| **Crossing to Ulster** (sea map) | From 1609 the Plantation of Ulster settled Lowland Scots, many of them Presbyterian, in the north of Ireland. Kintyre lies only about 20 km from Antrim. |
| **Over the Western Ocean** (sea map) | Between the 1680s and 1815 at least 100,000 Ulster Scots sailed for America, landing mostly at Pennsylvania and moving into the Appalachian back country. |
| **Innse Gall** (sea map) | Gaelic for the Hebrides, "islands of the foreigners", from the Norse years. |
| **Gold burns** (gold fields) | Scotland's 1869 Kildonan gold rush, panning in Highland burns (streams). |
| **Fiery Cross** card | The *crann-tàra*, a burning cross carried from glen to glen to summon a clan to arms. |
| **The Covenant** card | The National Covenant of 1638. |
| **Learning** track | Scotland's parish schools (the 1696 Education Act set out a school in every parish) and its old universities (St Andrews, 1413). |
| **Tweed** | Woollen cloth from Highland and Island weavers. |

## Names players see

### Land and resources
| Code | Terrain | Gives | Commodity (towers, knights rules) |
|---|---|---|---|
| `pine` | Pinewood (old Caledonian pine forest) | Timber | Paper |
| `moss` | Turf Moss (peat bog; *moss* is Scots for bog) | Turf | — |
| `glen` | Glen (sheep pasture) | Wool | Tweed |
| `rigs` | Oat Rigs (run-rig ridged fields) | Oats | — |
| `crags` | Crags | Stone | Silver |
| `moor` | Heather Moor (gives nothing; the Reiver starts here) | — | — |
| `gold` | Gold Burn (you choose any resource) | any | — |
| `sea` | Sea | — | — |

### Pieces
Croft (1 VP) · Tower (2 VP) · Barmkin (wall; each one lets you hold 2 more cards when a 7 is rolled) · Drove Road · Birlinn (ship) · Kern / Redshank / Galloglass (knights) · the Reiver · the Black Birlinn · Merchant (a trader at the tryst)

### Awards
Longest Drove (longest road/route, 2 VP) · Strongest Clan (largest army, 2 VP) · Shield of the Glens (beating off the longships, 1 VP each) · Seat of Learning / Merchant Burgh / Clan Seat (the three metropolis awards, +2 VP each)

### Lore cards (development deck: base and sea rules)
| Code | Name | Effect |
|---|---|---|
| `knight` | Hired Swords | Move the Reiver (or the Black Birlinn) and rob; counts toward Strongest Clan |
| `vp` | Standing Stones, Broch, Kirk, Ceilidh Hall, Market Cross | 1 VP, kept hidden |
| `roads` | Drovers' Gathering | Build 2 roads/birlinns free |
| `plenty` | Good Harvest | Take any 2 resources |
| `monopoly` | Black Rent | Name a resource; everyone gives you all of theirs |

### Progress cards (knights rules) — our own deck
**Learning (Kirk & School)**: Printing Press (1 VP) · Drovers' Guide (2 free roads/birlinns) · Smithy (promote up to 2 knights free) · Master Mason (croft to tower for 1 Oats + 1 Stone) · Barmkin Builders (free barmkin) · Laird's Almanac (choose the red and yellow dice) · Rich Harvest (2 Oats per Oat Rigs you border) · Deep Seam (2 Stone per Crags you border)

**Trade (Market & Harbour)**: Merchant (place the merchant: 2:1 for that land's resource, +1 VP) · Market Day (everyone gives you up to 2 of a resource) · Tweed Monopoly (everyone gives you 1 of a commodity) · Harbour Master (all your resource trades with the bank are 2:1 this turn) · Pedlar (take 1 card from each player ahead of you)

**Clan (Council & Clan)**: The Covenant (1 VP) · Gathering of the Clans (activate all your knights) · Fiery Cross (a free, active Kern) · Blackmail (each player gives you 1 random card) · Reiver Raid (move the Reiver and rob) · Sapper (knock down an opponent's barmkin)

### City improvements (knights rules)
| Level | Learning (Paper) | Trade (Tweed) | Clan (Silver) |
|---|---|---|---|
| 1 | Parish School | Market Cross | Muster Ground |
| 2 | Kirk Library | Tweed Hall | Clan Hall |
| 3 | Printing House — *Mill Lade*: if a roll gives you nothing, take 1 resource | Merchant Guild — *commodities trade 2:1* | Fortress — *Galloglass allowed* |
| 4 | University (metropolis) | Royal Burgh (metropolis) | Council of the Isles (metropolis; Finlaggan was the Lordship's seat) |
| 5 | Enlightenment | Tolbooth Exchange | High Seat |

## Art direction
- Palette: heather purple, peat brown, loch slate-blue, lichen green, oat gold, limewash white. Tartan only in **our own setts**: no registered clan tartans.
- Ornament: Pictish-stone and Insular knotwork *in the style of*, drawn fresh (no traced museum pieces).
- Characters (player portraits): a drover with collie, a crofter woman at the quern, a piper, a galloglass with an axe, a Hebridean birlinn steersman, an Ulster linen weaver, a Presbyterian minister, a herring girl.
- Reiver: steel bonnet, jack (padded coat), lance, on a hobby (small Border horse).
- Longships: dragon prows, striped sails, coming over a grey sea; the track ends at a beach with a burning beacon.
- Birlinns: single square sail, high stem and stern posts, oars; the Black Birlinn has a black sail.

## Music
Great Highland bagpipe sound, made in the browser: a chanter on the nine-note pipe scale (low G to high A, Mixolydian with a flat 7th) over drones on A, with gracenotes between notes (the pipes can't stop the air, so gracenotes separate repeated notes). **Original tunes only**, in pipe forms: a slow air for menus, a 6/8 jig and a 2/4 march for play, a lament when the longships win, and a quickstep for the winner.
