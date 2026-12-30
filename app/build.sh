#!/bin/sh
cd "$(dirname "$0")"
{
echo '<title>Data Engineer</title>'
cat early.html
echo '<style>'; cat fonts.css base.css style.css theme.css skin.css pro.css workspace.css grafite.css workstation.css wait.css paddock.css oro.css head.css; echo '</style>'
echo '<script>'; cat logo.js; echo '</script>'
cat body.html
# modelli 3D (modelli/build.py): testo inerte, decodificato da car3d.js solo quando la vista 3D lo chiede. Mai nel Muretto.
for c in proto f499 p992; do [ -f "cars/$c.b64" ] && { printf '<script type="text/plain" id="car-%s">' "$c"; cat "cars/$c.b64"; echo '</script>'; }; done
echo '<script>'; cat core.js wait.js chq.js duck.js srcmatch.js vdyn.js engine.js events.js cause.js sections.js line.js strat.js calib.js dlive.js charts.js depot.js ui1.js ui6.js ui3.js ui4.js ui5.js ui7.js ui8.js ui9.js ui10.js ui12.js ui13.js ui14.js ui15.js ui16.js ui11.js ui17.js ui18.js ui19.js ui20.js ui21.js ui22.js ui23.js ui24.js ui25.js ui26.js ui27.js ui28.js ui29.js ui30.js ui31.js ui33.js bop_data.js ui34.js ui35.js channels.js teledata.js replay.js ui36.js ui37.js ui38.js ui39.js ui40.js ui41.js ui42.js ui43.js evview.js secview.js lineview.js pedals.js ui44.js ui45.js teleng.js teledeck.js engdiag.js ui46.js ui47.js intro.js ui48.js ui49.js cartop.js ui50.js ui51.js pose3d.js coachwork.js car3d.js ui52.js muops.js muend.js lab.js garage.js runinfo.js suused.js archive.js backup.js realt.js head.js ai.js ui2.js; echo '</script>'
} > pitwall.html
{ echo '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'; cat pitwall.html; echo '</body></html>'; } > test.html

# The engineer's page (Muretto.html): only the Muretto. MURETTO keeps the order of the list above (later files wrap
# functions of earlier ones) and ends with muretto.js; tools/check_overrides.py checks it. Fonts without the
# faces the Muretto does not use (weight 700: the browser uses 600).
MURETTO="core.js wait.js strat.js calib.js dlive.js charts.js depot.js ui1.js ui6.js ui3.js ui9.js ui10.js ui12.js ui13.js ui14.js ui15.js ui16.js ui11.js ui17.js ui18.js ui19.js ui20.js ui21.js ui25.js ui27.js ui30.js ui33.js bop_data.js ui34.js ui37.js ui41.js intro.js ui48.js ui49.js cartop.js ui50.js ui52.js muops.js muend.js ai.js ui2.js muretto.js"
{
echo '<title>Muretto · Data Engineer</title>'
cat early.html
echo '<style>'; grep -v "font-weight: 700" fonts.css; cat base.css style.css theme.css skin.css pro.css workspace.css grafite.css workstation.css wait.css paddock.css oro.css head.css; echo '</style>'
echo '<script>'; cat logo.js; echo '</script>'
cat body.html
echo '<script>window.MURETTO_PAGE=true</script>'
echo '<script>'; cat $MURETTO; echo '</script>'
} > muretto.html
{ echo '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'; cat muretto.html; echo '</body></html>'; } > muretto-test.html
