# Builds posters.html for "The Making of Timar #05" from the feature list below.
# Open it in a browser to preview; each <section> is one 1080 x 1350 poster, exported at 2x (2160 x 2700).
import html

FEATURES = [
    {
        'name': 'Public site and Journal',
        'short': 'Home page on our own field photos, a satellite map of every site, and a Journal of past drives.',
        'title': 'The coast, before you sign in',
        'intro': 'Anyone can see where Saltwater Marina plants and what each drive did, without an account.',
        'points': [
            'Home page built on our own photos from the Rehri Goth flats',
            'Satellite map of every site, from Kaderu Island to Keti Bandar',
            'Journal of past drives and short reads on why mangroves matter',
        ],
        'main': 'home-hero', 'second': 'journal',
    },
    {
        'name': 'Sign in with a code',
        'short': 'A 6-digit code sent to your email, then you choose to adopt or volunteer.',
        'title': 'One code, no password to remember',
        'intro': 'Sign up takes a minute. Your email is checked before the account opens.',
        'points': [
            'Sign in with a 6-digit code sent to your email, or a password',
            'New accounts confirm their email with a code first',
            'Then choose what you came for: adopt mangroves or volunteer',
        ],
        'main': 'login', 'second': 'signup',
    },
    {
        'name': 'Adopt a mangrove',
        'short': 'Pick how many at Rs. 300 each, pay by bank or JazzCash, send the receipt.',
        'title': 'Adopt a mangrove from home',
        'intro': 'You do not need to be on the boat to put a mangrove in the mud.',
        'points': [
            'Choose how many mangroves, at Rs. 300 each',
            'Pay by bank transfer or JazzCash with your own reference, like TMR-0003',
            'Upload the receipt and Saltwater Marina confirms the payment',
        ],
        'main': 'a-adopt', 'second': 'a-pay',
    },
    {
        'name': 'Follow your plot',
        'short': 'Your mangroves get a plot code and a pin on the map, with a before and after view.',
        'title': 'Your mangroves get a plot and a pin',
        'intro': 'Once planted, every adoption lands in a named plot that you can find and follow.',
        'points': [
            'A plot code like KD-014, with coordinates that open in Google Maps',
            'Before and after slider: the same stake, months apart',
            'Ask for a follow-up and a volunteer goes back to photograph it',
        ],
        'main': 'a-mangroves', 'second': 'a-before-after',
    },
    {
        'name': 'Photo surveys',
        'short': 'Volunteers photograph each plot from its marked stakes, a coordinator checks them.',
        'title': 'Same stakes, same angles, every visit',
        'intro': 'Counting every plant is not possible in the creeks. Photos from fixed stakes are.',
        'points': [
            'Volunteers get survey tasks with the plot and how to find it',
            'One photo from each marked stake, facing north, east, south and west',
            'A coordinator checks the photos before adopters see them',
        ],
        'main': 'v-surveys', 'second': 'ad-survey-check',
    },
    {
        'name': 'Trips and drives',
        'short': 'Book a seat on a plantation drive or school visit from Rehri Goth jetty.',
        'title': 'Book a seat on the boat',
        'intro': 'Plantation drives and visits leave from Rehri Goth. Now you can book them online.',
        'points': [
            'See the date, boat time, seats left and price per seat',
            'Book seats for yourself or a group',
            'Saltwater Marina adds trips and tracks every booking and payment',
        ],
        'main': 'ad-trip-bookings', 'second': 'a-trips',
    },
    {
        'name': 'Volunteers',
        'short': 'Ask to join, get approved, log hours and print a certificate.',
        'title': 'From a request to the field team',
        'intro': 'Volunteers do the field work that keeps every plot record honest.',
        'points': [
            'Ask to volunteer with your area, free days and boat experience',
            'Saltwater Marina approves or declines each request',
            'Hours from drives and surveys add up to a printable certificate',
        ],
        'main': 'ad-volunteers', 'second': 'v-hours',
    },
    {
        'name': 'Plot registry',
        'short': 'Every plot mapped with its species, seedlings and who it belongs to.',
        'title': 'Every plot on one map',
        'intro': 'The registry is what ties a payment to a patch of mud you can visit.',
        'points': [
            'Saltwater Marina adds each plot with its location, area and species',
            'See who each plot is given to and when it was last surveyed',
            'Paid adoptions are assigned to a plot after planting',
        ],
        'main': 'ad-plots', 'second': 'a-mangroves',
    },
    {
        'name': 'Saltwater Marina portal',
        'short': 'Payments, users and roles, Journal content and notifications in one place.',
        'title': 'One place to run it all',
        'intro': 'The team on the ground runs Timar from a single portal.',
        'points': [
            'Confirm payments against the bank or JazzCash account',
            'Manage users and roles, and publish drives and articles to the Journal',
            'Notifications when a request, payment or survey needs a reply',
        ],
        'main': 'ad-users', 'second': 'ad-payments',
    },
]

TOTAL = len(FEATURES) + 1
e = html.escape


def header(n):
    return f'''<header>
  <div class="brand"><img src="shots/mark.svg" alt=""><span>Timar</span></div>
  <div class="count">{n:02d} / {TOTAL:02d}</div>
</header>'''


def cover():
    rows = ''.join(
        f'''<li><span class="num">{i:02d}</span><div><h3>{e(f['name'])}</h3><p>{e(f['short'])}</p></div></li>'''
        for i, f in enumerate(FEATURES, 1)
    )
    return f'''<section class="poster cover" id="p01">
{header(1)}
<p class="label">The Making of Timar #05</p>
<h1>What Timar does at FYP-I</h1>
<p class="intro">Nine features, built with Saltwater Marina. One poster for each, swipe through.</p>
<ol class="list">{rows}</ol>
<footer>Screens from the running app. People and payments shown are demo data.</footer>
</section>'''


def feature(i, f):
    pts = ''.join(f'<li><span class="num">{k}</span>{e(p)}</li>' for k, p in enumerate(f['points'], 1))
    return f'''<section class="poster" id="p{i + 1:02d}">
{header(i + 1)}
<p class="label">Feature {i:02d} of {len(FEATURES)}</p>
<h2 class="name">{e(f['name'])}</h2>
<h1>{e(f['title'])}</h1>
<p class="intro">{e(f['intro'])}</p>
<ul class="points">{pts}</ul>
<div class="shots">
  <img class="main" src="shots/{f['main']}.jpg" alt="">
  <img class="second" src="shots/{f['second']}.jpg" alt="">
</div>
</section>'''


CSS = '''
:root { --ink:#13291d; --ink-2:#1b3627; --paper:#f2f2ea; --soft:#b9c6b6; --leaf:#8fbb6c; --line:#2f4a3a; }
* { box-sizing:border-box; margin:0; padding:0; }
body { background:#0b1a12; font-family:"Anek Latin",system-ui,sans-serif; color:var(--paper); }
.poster { position:relative; display:flex; flex-direction:column; width:1080px; height:1350px; overflow:hidden; background:var(--ink); padding:56px 0 0 64px; margin:0 auto 40px; }
.poster > *:not(.shots) { margin-right:64px; }
header { display:flex; justify-content:space-between; align-items:center; }
.brand { display:flex; align-items:center; gap:16px; font-family:Tinos,serif; font-size:40px; }
.brand img { width:56px; height:56px; border-radius:14px; background:var(--paper); padding:4px; }
.count { font-family:"Azeret Mono",monospace; font-size:24px; color:var(--soft); }
.label { margin-top:56px; font-family:"Azeret Mono",monospace; font-size:21px; color:var(--leaf); }
h1 { margin-top:18px; font-family:Tinos,serif; font-weight:400; font-size:78px; line-height:1.02; letter-spacing:-0.5px; max-width:900px; }
.intro { margin-top:22px; font-size:26px; line-height:1.4; color:var(--soft); max-width:820px; }
.points { list-style:none; margin-top:30px; max-width:900px; border-top:1px solid var(--line); }
.points li { display:flex; gap:22px; align-items:baseline; padding:13px 0; border-bottom:1px solid var(--line); font-size:23px; line-height:1.3; }
.num { font-family:"Azeret Mono",monospace; font-size:18px; color:var(--leaf); min-width:30px; }
.shots { position:relative; flex:1; margin-top:52px; }
.shots .main { position:absolute; left:0; top:0; width:1080px; border-radius:20px 0 0 0; box-shadow:0 0 0 1px rgba(242,242,234,.14); }
.shots .second { position:absolute; right:40px; bottom:40px; width:560px; border-radius:16px;
  box-shadow:0 0 0 1px rgba(242,242,234,.25), 0 40px 70px -24px rgba(0,0,0,.75); }
.name { margin-top:10px; font-family:Tinos,serif; font-weight:400; font-size:46px; line-height:1.1; color:var(--leaf); }
.name + h1 { margin-top:14px; font-size:66px; }
.cover h1 { font-size:84px; white-space:nowrap; }
.list { list-style:none; margin-top:44px; display:grid; grid-template-columns:1fr 1fr; column-gap:48px; border-top:1px solid var(--line); }
.list li { display:flex; gap:18px; padding:27px 0 29px; border-bottom:1px solid var(--line); }
.list .num { padding-top:6px; }
.list h3 { font-family:Tinos,serif; font-weight:400; font-size:31px; line-height:1.1; }
.list p { margin-top:8px; font-size:19px; line-height:1.35; color:var(--soft); }
footer { position:absolute; left:64px; bottom:44px; font-family:"Azeret Mono",monospace; font-size:16px; color:var(--soft); }
'''

page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Making of Timar 05</title>
<link href="https://fonts.googleapis.com/css2?family=Anek+Latin:wght@400;500&family=Azeret+Mono:wght@400&family=Tinos:wght@400&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>
{cover()}
{''.join(feature(i, f) for i, f in enumerate(FEATURES, 1))}
</body></html>'''

open('posters.html', 'w', encoding='utf-8').write(page)
print('posters:', TOTAL)
