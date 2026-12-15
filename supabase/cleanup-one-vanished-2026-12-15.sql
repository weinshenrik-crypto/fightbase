-- ONE hat im Dezember 2026 seinen vorab veroeffentlichten Spielplan
-- zurueckgezogen: Die Einzelseiten ab ONE Friday Fights 185 antworten mit 404,
-- und die Sitemap fuehrt nur noch Events bis Mitte Januar. Der Import hat diese
-- Zeilen im November angelegt und loescht nie etwas (Absicht: lieber eine
-- verwaiste Zeile als ein Termin, der wegen eines Netzfehlers verschwindet).
--
-- Dass es keine Funkstoerung ist, zeigt FF 184: ONE hat es auf den 22.01.2027
-- verlegt — den Tag, an dem in der Tabelle FF 186 steht. Die Nummerierung ist
-- also neu. "Termine gehoeren belegt, im Zweifel lieber weggelassen."
--
-- Geprueft am 15.12.2026: alle 24 source_url unten -> HTTP 404. Kommen die
-- Events neu auf onefc.com, legt der naechste Lauf sie wieder an.
--
-- Im SQL-Editor erst Teil 1 markieren und ausfuehren, dann Teil 2.

-- 1) Ansehen (sollte 24 Zeilen liefern):
select slug, date, title, source_url
from events
where source = 'one'
  and slug in (
    'one-friday-fights-185-the-inner-circle-45',
    'one-friday-fights-186-the-inner-circle-46',
    'one-friday-fights-187-the-inner-circle-47',
    'one-samurai-8',
    'one-friday-fights-188-the-inner-circle-48',
    'one-friday-fights-189-the-inner-circle-49',
    'one-fight-night-52',
    'one-friday-fights-190-the-inner-circle-50',
    'one-friday-fights-191-the-inner-circle-51',
    'one-fight-night-53',
    'one-friday-fights-192-the-inner-circle-52',
    'one-friday-fights-193-the-inner-circle-53',
    'one-samurai-9',
    'one-friday-fights-194-the-inner-circle-54',
    'one-friday-fights-195-the-inner-circle-55',
    'one-fight-night-54',
    'one-friday-fights-196-the-inner-circle-56',
    'one-friday-fights-197-the-inner-circle-57',
    'one-samurai-11',
    'one-friday-fights-198-the-inner-circle-58',
    'one-friday-fights-199-the-inner-circle-59',
    'one-fight-night-55',
    'one-friday-fights-200-the-inner-circle-60',
    'one-friday-fights-201-the-inner-circle-61'
  )
order by date;

-- 2) Loeschen:
delete from events
where source = 'one'
  and slug in (
    'one-friday-fights-185-the-inner-circle-45',
    'one-friday-fights-186-the-inner-circle-46',
    'one-friday-fights-187-the-inner-circle-47',
    'one-samurai-8',
    'one-friday-fights-188-the-inner-circle-48',
    'one-friday-fights-189-the-inner-circle-49',
    'one-fight-night-52',
    'one-friday-fights-190-the-inner-circle-50',
    'one-friday-fights-191-the-inner-circle-51',
    'one-fight-night-53',
    'one-friday-fights-192-the-inner-circle-52',
    'one-friday-fights-193-the-inner-circle-53',
    'one-samurai-9',
    'one-friday-fights-194-the-inner-circle-54',
    'one-friday-fights-195-the-inner-circle-55',
    'one-fight-night-54',
    'one-friday-fights-196-the-inner-circle-56',
    'one-friday-fights-197-the-inner-circle-57',
    'one-samurai-11',
    'one-friday-fights-198-the-inner-circle-58',
    'one-friday-fights-199-the-inner-circle-59',
    'one-fight-night-55',
    'one-friday-fights-200-the-inner-circle-60',
    'one-friday-fights-201-the-inner-circle-61'
  );
