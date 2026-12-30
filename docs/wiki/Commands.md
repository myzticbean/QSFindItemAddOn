## For players

| Command | What it does |
| ------- | ------------ |
| `/finditem TO_BUY {item type \| item name}` | Finds shops that sell this item, so you can buy it |
| `/finditem TO_SELL {item type \| item name}` | Finds shops that buy this item, so you can sell it |
| `/finditem TO_BUY *` or `/finditem TO_SELL *` | Shows all of those shops, whatever the item |
| `/finditem hideshop` | Look at your shop and run this to keep it out of searches |
| `/finditem revealshop` | Look at a hidden shop and run this to bring it back |
| `/finditem` | Lists the commands in game, just the ones you may use |

`TO_BUY` and `TO_SELL` say what **you** want to do, not what the shop does. If other words are clearer for your players, change them in `config.yml`: `to-buy-autocomplete` and `to-sell-autocomplete` under `find-item-command`, then run `/finditemadmin reload`.

You don't need an item's full name. `/finditem TO_BUY excal` finds a sword called "Excalibur".

`/searchshop`, `/shopsearch` and `/searchitem` do the same as `/finditem`, and so does `/qs finditem`. You can change or remove the first three under `find-item-command.command-alias`, which needs a server restart. If another plugin already uses one of these names, its command may win.

## For staff

| Command | What it does |
| ------- | ------------ |
| `/finditemadmin reload` | Loads your changes to `config.yml` without a restart |
| `/finditemadmin debug-mode {enable \| disable}` | Writes a lot more to the console, for when you're hunting down a problem |

`/fiadmin` is the short version. Players without a staff permission don't see either of them: for them the command doesn't exist. Staff with `finditem.admin` can also hide and reveal other people's shops.

[Permissions](Permissions) lists what each command needs.
