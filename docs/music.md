# Music playback

Cassie can join a voice channel and play a per-server queue. The playback core comes from the existing local music work: `@discordjs/voice`, FFmpeg, and yt-dlp on Cassie's own machine.

Default prefix is `c.`. `c.play <song>` is an alias for `c.music play <song>`.

## Commands

| Command | What it does |
| --- | --- |
| `c.music play <song or url>` | Search or open a URL, attachment, or `data/music` file, then play or queue it |
| `c.music search <song> [number]` | Show search results, then queue a pick |
| `c.music insert <song>` | Queue a song to play next |
| `c.music playsingle <url>` | Queue only the first track from a playlist URL |
| `c.music playleave <song>` | Play a song, then leave |
| `c.music join` | Join your voice channel |
| `c.music queue` | List the current song and upcoming songs |
| `c.music upcoming` | List only the waiting songs |
| `c.music nowplaying` | Show the current song |
| `c.music skip` | Skip the current song |
| `c.music voteskip` | Vote to skip |
| `c.music previous` | Play the previous song |
| `c.music skipto <position>` | Jump to a queued song |
| `c.music pause` / `c.music resume` | Pause or resume |
| `c.music stop` | Stop, clear the queue, and leave |
| `c.music clear` | Clear upcoming songs and keep the current one |
| `c.music remove <position>` | Remove a queued song by position, `last`, range, user, or duplicates |
| `c.music shuffle` / `reverse` / `move` / `swap` / `sort` | Reorder the queue |
| `c.music loop [off\|track\|queue]` | Repeat the current track or the queue |
| `c.music volume [0-100]` | Show or set volume |
| `c.music seek` / `forward` / `backward` / `restart` | Move around inside the current song |
| `c.music autoplay` | Queue a related local search when the queue ends |
| `c.music stay` | Keep Cassie in the channel after the queue ends |
| `c.music dj [@role\|off]` | Limit playback controls to a DJ role |
| `c.music filter <name\|off>` | Apply a local FFmpeg filter |
| `c.music playlist ...` | Save and load local playlists |
| `c.music lyrics [song]` | Look up lyrics for the current song |
| `c.music history` | Show recently played tracks |
| `c.music grab` | DM the current song |
| `c.music settings` | Show or change vote skip, max length, and announce settings |

Queue positions stay consecutive after a removal. `c.skip` is still the skip GIF action; music skip is `c.music skip` or `c.play skip`.

## Host requirements

- **FFmpeg** on `PATH` (Cassie already uses it for GIF commands). `@discordjs/voice` uses FFmpeg to turn audio into Discord-ready Opus. The `ffmpeg-static` package is a fallback when `ffmpeg` is not on `PATH`. Direct links are downloaded by Node and piped into FFmpeg, so FFmpeg itself does not need HTTPS support.
- **yt-dlp**, installed with `youtube-dl-exec`. On Linux the wrapper needs **Python 3.11+** as `python3`. Windows uses the bundled `yt-dlp.exe`.
- Direct `.mp3` / `.ogg` / `.wav` links, Discord audio attachments, and files under `data/music` can play through FFmpeg alone.

Search tries YouTube first, then SoundCloud. Some hosts (including many cloud IPs) are blocked by YouTube; a direct audio URL or a SoundCloud result still works.

Spotify links are read for track, album, playlist, and artist names, then matched with the same local YouTube or SoundCloud search. Spotify itself is not streamed. Set `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`, or `spotify.clientId` and `spotify.clientSecret` in `config.json`. Tidal, Deezer, and Apple Music links are still skipped. Search the song name instead.

Each guild's queue lives on the shard that owns that guild. Queues are in memory and reset if that shard restarts. Playlists, history, DJ role, and 24/7 stay in Cassie's own database.
