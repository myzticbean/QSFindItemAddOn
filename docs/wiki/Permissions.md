| Permission | What it allows | Who has it by default |
| ---------- | -------------- | --------------------- |
| `finditem.use` | Searching with `/finditem` | Everyone |
| `finditem.hideshop` | Hiding and revealing your own shops | Everyone |
| `finditem.shoptp` | Teleporting to a shop by clicking it, if `tp-player-directly-to-shop` is on in the config | OP |
| `finditem.shoptp.own` | Teleporting to your own shops (you need `finditem.shoptp` as well) | Everyone |
| `finditem.shoptp-delay.bypass` | Skipping the teleport delay | OP |
| `finditem.shoptp.bypass-safetycheck` | Teleporting even if the landing spot looks dangerous | Nobody |
| `finditem.reload` | `/finditemadmin reload` | OP |
| `finditem.admin` | All staff commands, and hiding or revealing anyone's shop | OP |

- **Want your players to teleport to shops?** Give them `finditem.shoptp`. It's the one people miss most often.
- **Want to take away something everyone has?** Set that permission to `false` for the group in your permissions plugin.
- **"Nobody" really means nobody**, not even OPs. You have to grant that one yourself.

[Commands](Commands) shows what each of these is for.
