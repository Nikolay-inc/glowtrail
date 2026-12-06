# Словарь терминов Glowtrail

Один термин — одно слово во всей игре (интерфейс, карточки правил, подсказки Lumo, окна деревни, магазин, тексты
сторов). Исходник смысла — `en.json` и `ru.json`; перевод — по смыслу, коротко (кнопки и чипы узкие), на «ты»,
где язык это допускает. Ниже — общие правила и термины, затем таблица для каждого языка.

## Общие правила

- **Lumo** не переводится и не склоняется окончаниями (латиницей во всех языках, в том числе в кириллице, грузинском,
  армянском и греческом). Где грамматика требует падежа — переформулировать или использовать апостроф/дефис по
  нормам языка (тур. *Lumo'yu*, фин. *Lumon* допустимо, если так пишут иностранные имена).
- **Glowtrail** — название игры, не переводится.
- Значки валют `{coin}`, `{light}`, `{star}` — это картинки: слова «монеты»/«свет» рядом с ними не пишем.
- `**…**` — выделение ключевого слова в карточках правил, сохраняется вокруг переведённого термина.
- `{n}`, `{name}` и др. — подстановки, не переводятся. Множественное число — ICU
  `{n, plural, one {…} few {…} many {…} other {…}}` со всеми категориями `Intl.PluralRules` языка; `#` — число.
- Обращение на «ты»: de *du*, fr *tu*, es *tú*, it *tu*, pt-BR *você* (неформально), pt-PT *tu*, pl *ty*, nl *je/jij*,
  tr *sen*, cs/sk *ty*, ro *tu*, hu *te*, bg *ти*, hr/sl *ti*, el *εσύ*, sv/da/nb *du*, fi *sinä*, lt *tu*, lv *tu*,
  et *sina*, kk *сен*, uz *sen*, az *sən*, ka *შენ*, hy *դու*, be *ты*.
- Узбекский — латиница (oʻ, gʻ через U+02BB), казахский — кириллица.
- Названия языков в списке — на самих языках (`lang_*`, одинаковые во всех файлах).

## Термины (EN → RU)

| Понятие | EN | RU | Пояснение |
|---|---|---|---|
| герой | Lumo | Lumo | не переводится |
| свет (валюта) | light | свет | зажигает огни в деревне; значок `{light}` |
| монеты | coins | монеты | значок `{coin}` |
| звезда | star | звезда | 1–3 за уровень |
| светлячок | firefly | светлячок | необязательный сбор на поле |
| дорога (из плиток) | road / path | дорога | лента света от старта |
| плитка | tile | плитка | карточка хода |
| «прямо», «прямо ×2» | straight, straight ×2 | прямо, прямо ×2 | типы плиток |
| поворот | turn | поворот | плитка-«Г» |
| мост (плитка) | bridge | мост | ставится на воду |
| прыжок | jump | прыжок | перелетает клетку |
| выход: арка / дверь | arch / door | арка / дверь | арка-портал с замком; в обучении — «дверь» |
| фонарь | lantern | фонарь | нужно зажечь все |
| гаснущий фонарь | fading lantern | гаснущий фонарь | горит N ходов |
| поворотный мост | turning bridge | поворотный мост | крутится после каждой плитки |
| камень | rock | камень | |
| река / вода | river / water | река / вода | |
| грибные кольца | mushroom rings | грибные кольца | телепорт парами |
| туман | fog | туман | |
| тень | shadow | тень | гонится по дороге |
| «Побег» | Escape | «Побег» | цель уровня |
| лёд | ice | лёд | скольжение |
| сугроб | snowdrift | сугроб | тает от фонаря |
| ветер | wind | ветер | сдувает по стрелке |
| сигнальные огни / костры | signal fires | сигнальные огни / костры | зажигать по номерам |
| резерв («отложить») | reserve | резерв | слот для одной плитки |
| подсказка | hint | подсказка | |
| отменить ход | undo | отменить ход | |
| «Почти!» | Almost! | Почти! | экран после поражения |
| «+3 плитки» | +3 tiles | +3 плитки | |
| фонарик (прокачка) | flashlight / lookahead | фонарик | видно плитки наперёд |
| поворот плитки (заряд) | tile turn | поворот плитки | |
| мир «Долина» | The Valley | Долина | |
| мир «Туманный лес» | Misty Forest | Туманный лес | |
| мир «Ледяные вершины» | Icy Peaks | Ледяные вершины | |
| район «Лесной квартал» | Forest Quarter | Лесной квартал | |
| район «Горный город» | Mountain Town | Горный город | |
| деревня | village | деревня | |
| постройка; восстановить / улучшить / расцвет | building; restore / upgrade / bloom | постройка; восстановить / улучшить / расцвет | 3 уровня |
| улица, шаг улицы | street, street upgrade | улица, шаг улицы | |
| украшение | decoration | украшение | |
| уют | coziness | уют | шкала деревни |
| задания жителей | villager quests | задания жителей | |
| награда дня | daily reward | награда дня | календарь 7 дней |
| «Тропа дня» (14 фонарей) | Daily Trail | Тропа дня | |
| «Ночной поход» | Night Hike | Ночной поход | |
| испытание | challenge | испытание | каждый 10-й уровень |
| сундук | chest | сундук | |
| гардероб, вещь, набор, образ | wardrobe, item, set, look | гардероб, вещь, набор, образ | |
| мастерская (прокачка) | workshop | мастерская | |
| «Без рекламы+» | No Ads+ | Без рекламы+ | товар |
| стартовый набор | starter pack | стартовый набор | товар |
| ролик (реклама за награду) | video | ролик | |
| «Забрать» | Claim | Забрать | |
| «Путник» (имя по умолчанию, коллекция) | Wanderer | Путник | |
| «Северное сияние» (след) | Aurora | Северное сияние | |

Названия построек, вещей, наборов и украшений — ключи `building.*.name`, `item.*`, `set.*`, `decor.*` в файле языка:
один раз переведены там и дальше в других строках (задания, награды, окна) пишутся так же.

## По языкам

Таблицы ниже — выбор переводчика для каждого языка (термин EN → перевод). Новые строки переводить так же.

### ru — Русский

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | свет |
| coins | монеты |
| star | звезда |
| firefly | светлячок |
| road / path | дорога |
| tile | плитка |
| straight, straight ×2 | прямо, прямо ×2 |
| turn | поворот |
| bridge | мост |
| jump | прыжок |
| arch / door | арка / дверь |
| lantern | фонарь |
| fading lantern | гаснущий фонарь |
| turning bridge | поворотный мост |
| rock | камень |
| river / water | река / вода |
| mushroom rings | грибные кольца |
| fog | туман |
| shadow | тень |
| Escape | Побег |
| ice | лёд |
| snowdrift | сугроб |
| wind | ветер |
| signal fires / bonfires | сигнальные огни / костры |
| reserve | резерв |
| hint | подсказка |
| undo | отменить ход |
| Almost! | Почти! |
| +3 tiles | +3 плитки |
| flashlight / lookahead | Фонарик |
| tile turn | Поворот плитки |
| The Valley | Долина |
| Misty Forest | Туманный лес |
| Icy Peaks | Ледяные вершины |
| Forest Quarter | Лесной квартал |
| Mountain Town | Горный город |
| village | деревня |
| building; restore / upgrade / bloom | постройка; восстановить / улучшить / расцвет |
| street, street upgrade | улица, шаг улицы |
| decoration | украшение |
| coziness | уют |
| villager quests | задания жителей |
| daily reward | награда дня |
| Daily Trail | Тропа дня |
| Night Hike | Ночной поход |
| challenge | испытание |
| chest | сундук |
| wardrobe, item, set, look | гардероб, вещь, набор, образ |
| workshop | мастерская |
| No Ads+ | Без рекламы+ |
| starter pack | Стартовый набор |
| video | ролик |
| Claim | Забрать |
| Wanderer / Traveler | Путник |
| Aurora | Северное сияние |
| Light the Path | Освети тропу |
| Well | Колодец |
| Baker's House | Дом пекаря |
| Workshop | Мастерская |
| Mill | Мельница |
| Bridge | Мост |
| Garden | Сад |
| Chapel | Часовня |
| Lantern Square | Фонарная площадь |
| Lumo's House | Дом Lumo |
| Lighthouse | Маяк |
| Herbalist's Cottage | Домик травницы |
| Observatory | Обсерватория |
| Owl Post | Совиная почта |
| Mushroom Farm | Грибная ферма |
| Sawmill | Лесопилка |
| Lantern Workshop | Мастерская фонарей |
| Teahouse | Чайная |
| Forester's House | Дом лесника |
| Swing Bridge | Мост-качели |
| Glowing Lake | Светящееся озеро |
| Mine | Шахта |
| Forge | Кузница |
| Cable car | Канатная дорога |
| Crystal cave | Хрустальная пещера |
| Goat farm | Козья ферма |
| Bell tower | Колокольня |
| Hot springs | Горячие источники |
| Stone bridge | Каменный мост |
| Star temple | Звёздный храм |
| Summit beacon | Маяк на вершине |

### uk — Українська

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | світло |
| coins | монети |
| star | зірка |
| firefly | світлячок |
| road / path | дорога |
| tile | плитка |
| straight, straight ×2 | прямо, прямо ×2 |
| turn | поворот |
| bridge | міст |
| jump | стрибок |
| arch / door | арка / двері |
| lantern | ліхтар |
| fading lantern | ліхтар, що гасне |
| turning bridge | поворотний міст |
| rock | камінь |
| river / water | річка / вода |
| mushroom rings | грибні кільця |
| fog | туман |
| shadow | тінь |
| Escape | Втеча |
| ice | лід |
| snowdrift | замет |
| wind | вітер |
| signal fires / bonfires | сигнальні вогні / багаття |
| reserve | резерв |
| hint | підказка |
| undo | скасувати хід |
| Almost! | Майже! |
| +3 tiles | +3 плитки |
| flashlight / lookahead | Ліхтарик |
| tile turn | Поворот плитки |
| The Valley | Долина |
| Misty Forest | Туманний ліс |
| Icy Peaks | Крижані вершини |
| Forest Quarter | Лісовий квартал |
| Mountain Town | Гірське місто |
| village | село |
| building; restore / upgrade / bloom | будівля; відновити / покращити / розквіт |
| street, street upgrade | вулиця, крок вулиці |
| decoration | прикраса |
| coziness | затишок |
| villager quests | завдання мешканців |
| daily reward | нагорода дня |
| Daily Trail | Стежка дня |
| Night Hike | Нічний похід |
| challenge | випробування |
| chest | скриня |
| wardrobe, item, set, look | гардероб, річ, набір, образ |
| workshop | майстерня |
| No Ads+ | Без реклами+ |
| starter pack | Стартовий набір |
| video | ролик |
| Claim | Забрати |
| Wanderer / Traveler | Мандрівник |
| Aurora | Північне сяйво |
| Light the Path | Освітли стежку |
| Well | Криниця |
| Baker's House | Хата пекаря |
| Workshop | Майстерня |
| Mill | Млин |
| Bridge | Міст |
| Garden | Сад |
| Chapel | Каплиця |
| Lantern Square | Ліхтарна площа |
| Lumo's House | Дім Lumo |
| Lighthouse | Маяк |
| Herbalist's Cottage | Хатинка травниці |
| Observatory | Обсерваторія |
| Owl Post | Совина пошта |
| Mushroom Farm | Грибна ферма |
| Sawmill | Тартак |
| Lantern Workshop | Майстерня ліхтарів |
| Teahouse | Чайна |
| Forester's House | Хата лісника |
| Swing Bridge | Міст-гойдалка |
| Glowing Lake | Сяйливе озеро |
| Mine | Шахта |
| Forge | Кузня |
| Cable car | Канатна дорога |
| Crystal cave | Кришталева печера |
| Goat farm | Козяча ферма |
| Bell tower | Дзвіниця |
| Hot springs | Гарячі джерела |
| Stone bridge | Кам’яний міст |
| Star temple | Зоряний храм |
| Summit beacon | Маяк на вершині |

### de — Deutsch

| EN | de |
|---|---|
| Lumo | Lumo |
| light | Licht |
| coins | Münzen |
| star | Stern |
| firefly | Glühwürmchen |
| road / path | Weg / Pfad |
| tile | Plättchen |
| straight, straight ×2 | Gerade, Gerade ×2 |
| turn | Kurve |
| bridge | Brücke |
| jump | Sprung |
| arch / door | Torbogen / Tür |
| lantern | Laterne |
| fading lantern | erlöschende Laterne |
| turning bridge | Drehbrücke |
| rock | Fels |
| river / water | Fluss / Wasser |
| mushroom rings | Pilzringe |
| fog | Nebel |
| shadow | Schatten |
| Escape | Flucht |
| ice | Eis |
| snowdrift | Schneewehe |
| wind | Wind |
| signal fires | Signalfeuer (kurz: Feuer) |
| reserve | Reserve |
| hint | Tipp |
| undo | Zug zurück |
| Almost! | Fast! |
| +3 tiles | +3 Plättchen |
| flashlight / lookahead | Taschenlampe |
| tile turn | Plättchen drehen |
| move / cell | Zug / Feld |
| level | Level |
| The Valley | Das Tal |
| Misty Forest | Nebelwald |
| Icy Peaks | Eisgipfel |
| Forest Quarter | Waldviertel |
| Mountain Town | Bergstadt |
| village | Dorf |
| building; restore / upgrade / bloom | Gebäude; restaurieren / ausbauen / Blüte (erblühen) |
| building level (lv.) | Stufe (St.) |
| street, street upgrade | Straße, Straßenausbau |
| decoration | Deko |
| coziness | Gemütlichkeit |
| villager quests | Dorfaufträge |
| weekly quest | Wochenauftrag |
| daily reward | Tagesbelohnung |
| Daily Trail | Tagespfad |
| Night Hike | Nachtwanderung |
| hike light (огонёк похода) | Flämmchen |
| stage | Etappe |
| challenge | Prüfung |
| chest | Truhe |
| wardrobe, item, set, look | Kleiderschrank, Teil, Set, Look |
| workshop | Werkstatt |
| No Ads+ | Werbefrei+ |
| starter pack | Starterpaket |
| video | Video |
| Claim | Abholen |
| Wanderer | Wanderer |
| Aurora | Nordlicht |
| streak / freeze | Serie / Serienschutz |
| Well | Brunnen |
| Baker's House | Bäckerei |
| Workshop | Werkstatt |
| Mill | Mühle |
| Bridge | Brücke |
| Garden | Garten |
| Chapel | Kapelle |
| Lantern Square | Laternenplatz |
| Lumo's House | Haus von Lumo |
| Lighthouse | Leuchtturm |
| Herbalist's Cottage | Kräuterhütte |
| Observatory | Sternwarte |
| Owl Post | Eulenpost |
| Mushroom Farm | Pilzfarm |
| Sawmill | Sägewerk |
| Lantern Workshop | Laternenwerkstatt |
| Teahouse | Teehaus |
| Forester's House | Försterhaus |
| Swing Bridge | Hängebrücke |
| Glowing Lake | Leuchtsee |
| Mine | Bergwerk |
| Forge | Schmiede |
| Cable car | Seilbahn |
| Crystal cave | Kristallhöhle |
| Goat farm | Ziegenhof |
| Bell tower | Glockenturm |
| Hot springs | Heiße Quellen |
| Stone bridge | Steinbrücke |
| Star temple | Sternentempel |
| Summit beacon | Gipfelleuchte |

### fr — Français

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | lumière |
| coins | pièces |
| star | étoile |
| firefly | luciole |
| road / path | chemin |
| tile | tuile |
| straight, straight ×2 | tout droit, tout droit ×2 |
| turn | virage |
| bridge | pont |
| jump | saut |
| arch / door | arche / porte |
| lantern | lanterne |
| fading lantern | lanterne fugace |
| turning bridge | pont tournant |
| rock | rocher |
| river / water | rivière / eau |
| mushroom rings | ronds de champignons |
| fog | brouillard |
| shadow | ombre |
| Escape | Évasion |
| ice | glace |
| snowdrift | congère |
| wind | vent |
| signal fires | feux de signal / feux |
| reserve | réserve |
| hint | indice |
| undo | annuler le coup |
| Almost! | Presque ! |
| +3 tiles | +3 tuiles |
| flashlight / lookahead | Torche |
| tile turn | Pivot de tuile |
| The Valley | La Vallée |
| Misty Forest | Forêt brumeuse |
| Icy Peaks | Pics glacés |
| Forest Quarter | Quartier forestier |
| Mountain Town | Ville de montagne |
| village | village |
| building; restore / upgrade / bloom | bâtiment ; restaurer / améliorer / floraison |
| street, street upgrade | rue, amélioration de rue |
| decoration | décoration |
| coziness | confort |
| villager quests | quêtes des villageois |
| daily reward | récompense du jour |
| Daily Trail | Sentier du jour |
| Night Hike | Balade nocturne |
| challenge | défi |
| chest | coffre |
| wardrobe, item, set, look | garde-robe, objet, ensemble, look |
| workshop | atelier |
| No Ads+ | Sans pub+ |
| starter pack | pack de départ |
| video | vidéo |
| Claim | Récupérer |
| Wanderer | Voyageur |
| Aurora | Aurore boréale |
| Well | Puits |
| Baker's House | Boulangerie |
| Workshop | Atelier |
| Mill | Moulin |
| Bridge | Pont |
| Garden | Jardin |
| Chapel | Chapelle |
| Lantern Square | Place aux Lanternes |
| Lumo's House | Maison de Lumo |
| Lighthouse | Phare |
| Herbalist's Cottage | Chaumière de l'herboriste |
| Observatory | Observatoire |
| Owl Post | Poste des hiboux |
| Mushroom Farm | Champignonnière |
| Sawmill | Scierie |
| Lantern Workshop | Atelier des lanternes |
| Teahouse | Maison de thé |
| Forester's House | Maison du garde |
| Swing Bridge | Pont suspendu |
| Glowing Lake | Lac lumineux |
| Mine | Mine |
| Forge | Forge |
| Cable car | Téléphérique |
| Crystal cave | Grotte de cristal |
| Goat farm | Chèvrerie |
| Bell tower | Clocher |
| Hot springs | Sources chaudes |
| Stone bridge | Pont de pierre |
| Star temple | Temple des étoiles |
| Summit beacon | Phare du sommet |

### es — Español

| EN | es |
|---|---|
| Lumo | Lumo |
| light | luz |
| coins | monedas |
| star | estrella |
| firefly | luciérnaga |
| road / path | camino |
| tile | ficha |
| straight, straight ×2 | recto, recto ×2 |
| turn | giro |
| bridge | puente |
| jump | salto |
| arch / door | arco / puerta |
| lantern | farol |
| fading lantern | farol fugaz |
| turning bridge | puente giratorio |
| rock | roca |
| river / water | río / agua |
| mushroom rings | anillos de hongos |
| fog | niebla |
| shadow | sombra |
| Escape | Huida |
| ice | hielo |
| snowdrift | ventisquero |
| wind | viento |
| signal fires / bonfire | fuegos de señal / hoguera |
| reserve | reserva |
| hint | pista |
| undo | deshacer jugada |
| Almost! | ¡Casi! |
| +3 tiles | +3 fichas |
| flashlight / lookahead | Linterna |
| tile turn | Giro de ficha |
| The Valley | El Valle |
| Misty Forest | Bosque Brumoso |
| Icy Peaks | Picos Helados |
| Forest Quarter | Barrio del Bosque |
| Mountain Town | Pueblo de Montaña |
| village | aldea |
| building; restore / upgrade / bloom | edificio; restaurar / mejorar / esplendor (botón «Esplendor», verbo «florecer») |
| street, street upgrade | calle, mejora de calle |
| decoration | adorno |
| coziness | calidez |
| villager quests | encargos de vecinos |
| daily reward | recompensa diaria |
| Daily Trail | Senda diaria |
| Night Hike | Ruta nocturna |
| challenge | desafío |
| chest | cofre |
| wardrobe, item, set, look | armario, objeto, conjunto, atuendo |
| workshop | taller |
| No Ads+ | Sin anuncios+ |
| starter pack | pack de inicio |
| video | video |
| Claim | Recoger |
| Wanderer | Caminante |
| Aurora | Aurora boreal |
| level | nivel |
| cell | casilla |
| Well (building) | Pozo |
| Baker's House (building) | Panadería |
| Workshop (building) | Taller |
| Mill (building) | Molino |
| Bridge (building) | Puente |
| Garden (building) | Jardín |
| Chapel (building) | Capilla |
| Lantern Square (building) | Plaza de los Faroles |
| Lumo's House (building) | Casa de Lumo |
| Lighthouse (building) | Faro |
| Herbalist's Cottage (building) | Casa de la herbolaria |
| Observatory (building) | Observatorio |
| Owl Post (building) | Correo de búhos |
| Mushroom Farm (building) | Granja de hongos |
| Sawmill (building) | Aserradero |
| Lantern Workshop (building) | Taller de faroles |
| Teahouse (building) | Casa de té |
| Forester's House (building) | Casa del guardabosques |
| Swing Bridge (building) | Puente colgante |
| Glowing Lake (building) | Lago luminoso |
| Mine (building) | Mina |
| Forge (building) | Fragua |
| Cable car (building) | Teleférico |
| Crystal cave (building) | Cueva de cristal |
| Goat farm (building) | Granja de cabras |
| Bell tower (building) | Campanario |
| Hot springs (building) | Aguas termales |
| Stone bridge (building) | Puente de piedra |
| Star temple (building) | Templo estelar |
| Summit beacon (building) | Faro de la cima |

### it — Italiano

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | luce |
| coins | monete |
| star | stella |
| firefly | lucciola |
| road / path | strada |
| tile | tessera |
| straight, straight ×2 | dritto, dritto ×2 |
| turn | curva |
| bridge | ponte |
| jump | salto |
| arch / door | arco / porta |
| lantern | lanterna |
| fading lantern | lanterna a tempo |
| turning bridge | ponte girevole |
| rock | roccia |
| river / water | fiume / acqua |
| mushroom rings | anelli di funghi |
| fog | nebbia |
| shadow | ombra |
| Escape | Fuga |
| ice | ghiaccio |
| snowdrift | cumulo di neve |
| wind | vento |
| signal fires / bonfire | segnali di fuoco / falò |
| reserve | riserva |
| hint | suggerimento |
| undo | annulla mossa |
| Almost! | Quasi! |
| +3 tiles | +3 tessere |
| flashlight / lookahead | Torcia |
| tile turn | Ruota tessera |
| The Valley | La Valle |
| Misty Forest | Bosco Nebbioso |
| Icy Peaks | Vette Ghiacciate |
| Forest Quarter | Quartiere del Bosco |
| Mountain Town | Borgo Montano |
| village | villaggio |
| building; restore / upgrade / bloom | edificio; restaura / migliora / fioritura |
| street, street upgrade | via, miglioria della via |
| decoration | decorazione |
| coziness | accoglienza |
| villager quests | missioni degli abitanti |
| daily reward | premio del giorno |
| Daily Trail | Sentiero del giorno |
| Night Hike | Gita notturna |
| challenge | sfida |
| chest | forziere |
| wardrobe, item, set, look | guardaroba, capo, completo, look |
| workshop | bottega |
| No Ads+ | Senza pubblicità+ |
| starter pack | pacchetto iniziale |
| video | video |
| Claim | Riscuoti |
| Wanderer (default name, collection) | Viandante |
| Aurora | Aurora boreale |
| Well | Pozzo |
| Baker's House | Forno |
| Workshop | Bottega |
| Mill | Mulino |
| Bridge | Ponte |
| Garden | Giardino |
| Chapel | Cappella |
| Lantern Square | Piazza delle Lanterne |
| Lumo's House | Casa di Lumo |
| Lighthouse | Faro |
| Herbalist's Cottage | Casa dell'erborista |
| Observatory | Osservatorio |
| Owl Post | Posta dei gufi |
| Mushroom Farm | Fungaia |
| Sawmill | Segheria |
| Lantern Workshop | Bottega delle lanterne |
| Teahouse | Casa del tè |
| Forester's House | Casa del guardaboschi |
| Swing Bridge | Ponte sospeso |
| Glowing Lake | Lago luminoso |
| Mine | Miniera |
| Forge | Fucina |
| Cable car | Funivia |
| Crystal cave | Grotta di cristallo |
| Goat farm | Caprile |
| Bell tower | Campanile |
| Hot springs | Terme |
| Stone bridge | Ponte di pietra |
| Star temple | Tempio stellato |
| Summit beacon | Faro della vetta |

### pt-BR — Português do Brasil

| EN | pt-BR |
|---|---|
| Lumo | Lumo |
| light | luz |
| coins | moedas |
| star | estrela |
| firefly | vaga-lume |
| road / path | caminho |
| tile | peça |
| straight, straight ×2 | reto, reto ×2 |
| turn | curva |
| bridge | ponte |
| jump | pulo |
| arch / door | arco / porta |
| lantern | lampião |
| fading lantern | lampião fugaz |
| turning bridge | ponte giratória |
| rock | pedra |
| river / water | rio / água |
| mushroom rings | anéis de cogumelos |
| fog | neblina |
| shadow | sombra |
| Escape | Fuga |
| ice | gelo |
| snowdrift | monte de neve |
| wind | vento |
| signal fires / bonfire | fogueiras de sinal / fogueira |
| reserve | reserva |
| hint | dica |
| undo | desfazer jogada |
| Almost! | Quase! |
| +3 tiles | +3 peças |
| flashlight / lookahead | Lanterna |
| tile turn | Girar peça |
| The Valley | O Vale |
| Misty Forest | Floresta Nebulosa |
| Icy Peaks | Picos Gelados |
| Forest Quarter | Bairro da Floresta |
| Mountain Town | Cidade da Montanha |
| village | vila |
| building; restore / upgrade / bloom | construção; restaurar / melhorar / esplendor (botão “Esplendor”, verbo “florescer”) |
| street, street upgrade | rua, melhoria de rua |
| decoration | enfeite |
| coziness | aconchego |
| villager quests | missões dos moradores |
| daily reward | recompensa diária |
| Daily Trail | Trilha do dia |
| Night Hike | Caminhada noturna |
| challenge | desafio |
| chest | baú |
| wardrobe, item, set, look | guarda-roupa, item, conjunto, visual |
| workshop | oficina |
| No Ads+ | Sem anúncios+ |
| starter pack | pacote inicial |
| video | vídeo |
| Claim | Pegar |
| Wanderer | Andarilho |
| Aurora | Aurora boreal |
| level | fase (de jogo); nível (de construção) |
| cell | casa |
| Well (building) | Poço |
| Baker's House (building) | Padaria |
| Workshop (building) | Oficina |
| Mill (building) | Moinho |
| Bridge (building) | Ponte |
| Garden (building) | Jardim |
| Chapel (building) | Capela |
| Lantern Square (building) | Praça dos Lampiões |
| Lumo's House (building) | Casa do Lumo |
| Lighthouse (building) | Farol |
| Herbalist's Cottage (building) | Cabana da herbalista |
| Observatory (building) | Observatório |
| Owl Post (building) | Correio-coruja |
| Mushroom Farm (building) | Fazenda de cogumelos |
| Sawmill (building) | Serraria |
| Lantern Workshop (building) | Oficina de lampiões |
| Teahouse (building) | Casa de chá |
| Forester's House (building) | Casa do guarda-florestal |
| Swing Bridge (building) | Ponte suspensa |
| Glowing Lake (building) | Lago brilhante |
| Mine (building) | Mina |
| Forge (building) | Forja |
| Cable car (building) | Teleférico |
| Crystal cave (building) | Caverna de cristal |
| Goat farm (building) | Fazenda de cabras |
| Bell tower (building) | Campanário |
| Hot springs (building) | Fontes termais |
| Stone bridge (building) | Ponte de pedra |
| Star temple (building) | Templo estelar |
| Summit beacon (building) | Farol do cume |

### pt-PT — Português europeu

| EN | pt-PT |
|---|---|
| Lumo | Lumo |
| light | luz |
| coins | moedas |
| star | estrela |
| firefly | pirilampo |
| road / path | caminho |
| tile | peça |
| straight, straight ×2 | em frente, em frente ×2 |
| turn | curva |
| bridge | ponte |
| jump | salto |
| arch / door | arco / porta |
| lantern | candeeiro |
| fading lantern | candeeiro fugaz |
| turning bridge | ponte giratória |
| rock | rocha |
| river / water | rio / água |
| mushroom rings | anéis de cogumelos |
| fog | nevoeiro |
| shadow | sombra |
| Escape | Fuga |
| ice | gelo |
| snowdrift | monte de neve |
| wind | vento |
| signal fires / bonfire | fogueiras de sinal / fogueira |
| reserve | reserva |
| hint | pista |
| undo | anular jogada |
| Almost! | Quase! |
| +3 tiles | +3 peças |
| flashlight / lookahead | Lanterna |
| tile turn | Rodar peça |
| The Valley | O Vale |
| Misty Forest | Floresta Enevoada |
| Icy Peaks | Picos Gelados |
| Forest Quarter | Bairro da Floresta |
| Mountain Town | Vila da Montanha |
| village | aldeia |
| building; restore / upgrade / bloom | edifício; restaurar / melhorar / esplendor (botão “Esplendor”, verbo “florescer”) |
| street, street upgrade | rua, melhoria de rua |
| decoration | decoração |
| coziness | conforto |
| villager quests | tarefas dos aldeões |
| daily reward | prémio diário |
| Daily Trail | Trilho do dia |
| Night Hike | Passeio noturno |
| challenge | desafio |
| chest | arca |
| wardrobe, item, set, look | roupeiro, artigo, conjunto, visual |
| workshop | oficina |
| No Ads+ | Sem anúncios+ |
| starter pack | pack inicial |
| video | vídeo |
| Claim | Receber |
| Wanderer | Caminhante |
| Aurora | Aurora boreal |
| level | nível |
| cell | casa |
| Well (building) | Poço |
| Baker's House (building) | Padaria |
| Workshop (building) | Oficina |
| Mill (building) | Moinho |
| Bridge (building) | Ponte |
| Garden (building) | Jardim |
| Chapel (building) | Capela |
| Lantern Square (building) | Praça dos Candeeiros |
| Lumo's House (building) | Casa do Lumo |
| Lighthouse (building) | Farol |
| Herbalist's Cottage (building) | Casinha da ervanária |
| Observatory (building) | Observatório |
| Owl Post (building) | Correio-mocho |
| Mushroom Farm (building) | Quinta dos cogumelos |
| Sawmill (building) | Serração |
| Lantern Workshop (building) | Oficina de candeeiros |
| Teahouse (building) | Casa de chá |
| Forester's House (building) | Casa do guarda-florestal |
| Swing Bridge (building) | Ponte suspensa |
| Glowing Lake (building) | Lago luminoso |
| Mine (building) | Mina |
| Forge (building) | Forja |
| Cable car (building) | Teleférico |
| Crystal cave (building) | Gruta de cristal |
| Goat farm (building) | Quinta das cabras |
| Bell tower (building) | Campanário |
| Hot springs (building) | Termas |
| Stone bridge (building) | Ponte de pedra |
| Star temple (building) | Templo estelar |
| Summit beacon (building) | Farol do cume |

### pl — Polski

| EN | Polski |
|---|---|
| Lumo | Lumo |
| light (currency) | światło |
| coins | monety |
| star | gwiazdka |
| firefly | świetlik |
| road / path | droga |
| tile | płytka |
| straight, straight ×2 | prosto, prosto ×2 |
| turn | zakręt |
| bridge (tile) | most |
| jump | skok |
| arch / door | łuk / drzwi |
| lantern | latarnia |
| fading lantern | gasnąca latarnia |
| turning bridge | obrotowy most |
| rock | kamień |
| river / water | rzeka / woda |
| mushroom rings | grzybowe kręgi |
| fog | mgła |
| shadow | cień |
| Escape | Ucieczka |
| ice | lód |
| snowdrift | zaspa |
| wind | wiatr |
| signal fires / bonfire | ogniska sygnałowe / ognisko |
| reserve | rezerwa |
| hint | podpowiedź |
| undo | cofnij ruch |
| Almost! | Prawie! |
| +3 tiles | +3 płytki |
| flashlight / lookahead | latarka |
| tile turn | obrót płytki |
| The Valley | Dolina |
| Misty Forest | Mglisty Las |
| Icy Peaks | Lodowe Szczyty |
| Forest Quarter | Leśna Dzielnica |
| Mountain Town | Górskie Miasteczko |
| village | wioska |
| building | budynek |
| restore / upgrade / bloom | odbuduj / ulepsz / rozkwit |
| street, street upgrade | ulica, etap ulicy |
| decoration | ozdoba |
| coziness | przytulność |
| villager quests | zadania mieszkańców |
| daily reward | nagroda dnia |
| Daily Trail | Ścieżka dnia |
| Night Hike | Nocna wędrówka |
| challenge | wyzwanie |
| chest | skrzynia |
| wardrobe, item, set, look | garderoba, rzecz, zestaw, styl |
| workshop | warsztat |
| No Ads+ | Bez reklam+ |
| starter pack | pakiet startowy |
| video (rewarded ad) | filmik |
| Claim | Odbierz |
| Wanderer | Wędrowiec |
| Aurora | Zorza polarna |
| Well | Studnia |
| Baker's House | Piekarnia |
| Workshop | Warsztat |
| Mill | Młyn |
| Bridge | Most |
| Garden | Ogród |
| Chapel | Kaplica |
| Lantern Square | Plac Latarni |
| Lumo's House | Dom Lumo |
| Lighthouse | Latarnia morska |
| Herbalist's Cottage | Chatka zielarki |
| Observatory | Obserwatorium |
| Owl Post | Sowia poczta |
| Mushroom Farm | Farma grzybów |
| Sawmill | Tartak |
| Lantern Workshop | Pracownia latarni |
| Teahouse | Herbaciarnia |
| Forester's House | Leśniczówka |
| Swing Bridge | Most wiszący |
| Glowing Lake | Świetliste jezioro |
| Mine | Kopalnia |
| Forge | Kuźnia |
| Cable car | Kolejka linowa |
| Crystal cave | Kryształowa jaskinia |
| Goat farm | Kozia farma |
| Bell tower | Dzwonnica |
| Hot springs | Gorące źródła |
| Stone bridge | Kamienny most |
| Star temple | Gwiezdna świątynia |
| Summit beacon | Latarnia na szczycie |

### nl — Nederlands

| EN | nl |
|---|---|
| Lumo | Lumo |
| light | licht |
| coins | munten |
| star | ster |
| firefly | vuurvliegje |
| road / path | weg / pad |
| tile | tegel |
| straight, straight ×2 | rechtdoor, rechtdoor ×2 |
| turn | bocht |
| bridge | brug |
| jump | sprong |
| arch / door | boog / deur |
| lantern | lantaarn |
| fading lantern | doofende lantaarn |
| turning bridge | draaibrug |
| rock | rots |
| river / water | rivier / water |
| mushroom rings | heksenkringen (kring) |
| fog | mist |
| shadow | schaduw |
| Escape | Ontsnapping |
| ice | ijs |
| snowdrift | sneeuwhoop |
| wind | wind |
| signal fires | signaalvuren (vuur) |
| reserve | reserve |
| hint | hint |
| undo | zet terug |
| Almost! | Bijna! |
| +3 tiles | +3 tegels |
| flashlight / lookahead | zaklamp |
| tile turn | tegel draaien |
| The Valley | Het Dal |
| Misty Forest | Nevelwoud |
| Icy Peaks | IJstoppen |
| Forest Quarter | Boswijk |
| Mountain Town | Bergstad |
| village | dorp |
| building; restore / upgrade / bloom | gebouw; herstellen / verbeteren / bloei |
| street, street upgrade | straat, straatverbetering |
| decoration | versiering |
| coziness | gezelligheid |
| villager quests | dorpsopdrachten |
| daily reward | dagbeloning |
| Daily Trail | Dagpad |
| Night Hike | Nachttocht |
| challenge | uitdaging |
| chest | kist |
| wardrobe, item, set, look | garderobe, item, set, look |
| workshop | werkplaats |
| No Ads+ | Reclamevrij+ |
| starter pack | startpakket |
| video | video |
| Claim | Ophalen |
| Wanderer | Reiziger |
| Aurora | Noorderlicht |
| Well | Waterput |
| Baker's House | Bakkershuis |
| Workshop | Werkplaats |
| Mill | Molen |
| Bridge | Brug |
| Garden | Tuin |
| Chapel | Kapel |
| Lantern Square | Lantaarnplein |
| Lumo's House | Huis van Lumo |
| Lighthouse | Vuurtoren |
| Herbalist's Cottage | Kruidenhuisje |
| Observatory | Sterrenwacht |
| Owl Post | Uilenpost |
| Mushroom Farm | Paddenstoelhof |
| Sawmill | Zagerij |
| Lantern Workshop | Lantaarnmakerij |
| Teahouse | Theehuis |
| Forester's House | Boswachtershuis |
| Swing Bridge | Hangbrug |
| Glowing Lake | Lichtend meer |
| Mine | Mijn |
| Forge | Smidse |
| Cable car | Kabelbaan |
| Crystal cave | Kristalgrot |
| Goat farm | Geitenboerderij |
| Bell tower | Klokkentoren |
| Hot springs | Warme bronnen |
| Stone bridge | Stenen brug |
| Star temple | Sterrentempel |
| Summit beacon | Topbaken |

### tr — Türkçe

| EN | перевод |
|---|---|
| Lumo | Lumo (ekler kesme işaretiyle: Lumo'yu, Lumo'nun) |
| light | ışık |
| coins | altın |
| star | yıldız |
| firefly | ateş böceği |
| road / path | yol |
| tile | karo |
| straight, straight ×2 | düz, düz ×2 |
| turn | dönüş |
| bridge | köprü |
| jump | atlama |
| arch / door | kemer / kapı |
| lantern | fener |
| fading lantern | sönen fener |
| turning bridge | dönen köprü |
| rock | kaya |
| river / water | nehir / su |
| mushroom rings | mantar halkaları |
| fog | sis |
| shadow | gölge |
| Escape | Kaçış |
| ice | buz |
| snowdrift | kar yığını |
| wind | rüzgâr |
| signal fires / bonfire | işaret ateşleri / ateş |
| reserve | yedek |
| hint | ipucu |
| undo | geri al |
| Almost! | Az kaldı! |
| +3 tiles | +3 karo |
| flashlight / lookahead | el feneri |
| tile turn | Karo Çevirme |
| level | seviye |
| chapter | bölüm |
| move | hamle |
| cell | kare |
| deck | deste |
| The Valley | Vadi |
| Misty Forest | Sisli Orman |
| Icy Peaks | Buzlu Zirveler |
| Forest Quarter | Orman Mahallesi |
| Mountain Town | Dağ Kasabası |
| village | köy |
| building; restore / upgrade / bloom | yapı; onar / geliştir / çiçeklendir (çiçek açmak) |
| street, street upgrade | sokak, sokak yenileme |
| decoration | süs |
| coziness | huzur |
| villager quests | köylü görevleri |
| weekly quest | haftanın görevi |
| daily reward | günün ödülü |
| Daily Trail | Günün Patikası |
| Night Hike | Gece Yürüyüşü |
| stage (hike) | aşama |
| streak / freeze | seri / dondurma |
| challenge | meydan okuma |
| chest | sandık |
| wardrobe, item, set, look | gardırop, eşya, takım, görünüm |
| workshop | atölye |
| No Ads+ | Reklamsız+ |
| starter pack | Başlangıç paketi |
| video | video |
| Claim | Al |
| Wanderer | Gezgin |
| Aurora | Kuzey Işıkları |
| Well | Kuyu |
| Baker's House | Fırıncı Evi |
| Workshop | Atölye |
| Mill | Değirmen |
| Bridge | Köprü |
| Garden | Bahçe |
| Chapel | Şapel |
| Lantern Square | Fener Meydanı |
| Lumo's House | Lumo'nun Evi |
| Lighthouse | Deniz Feneri |
| Herbalist's Cottage | Şifacı Kulübesi |
| Observatory | Gözlemevi |
| Owl Post | Baykuş Postası |
| Mushroom Farm | Mantar Çiftliği |
| Sawmill | Bıçkıhane |
| Lantern Workshop | Fener Atölyesi |
| Teahouse | Çay Evi |
| Forester's House | Korucu Evi |
| Swing Bridge | Asma Köprü |
| Glowing Lake | Işıltılı Göl |
| Mine | Maden |
| Forge | Demirhane |
| Cable car | Teleferik |
| Crystal cave | Kristal Mağara |
| Goat farm | Keçi Çiftliği |
| Bell tower | Çan Kulesi |
| Hot springs | Kaplıca |
| Stone bridge | Taş Köprü |
| Star temple | Yıldız Tapınağı |
| Summit beacon | Zirve Feneri |

### cs — Čeština

| EN | Čeština |
|---|---|
| Lumo | Lumo |
| light (currency) | světlo |
| coins | mince |
| star | hvězda |
| firefly | světluška |
| road / path | cesta |
| tile | dlaždice |
| straight, straight ×2 | rovně, rovně ×2 |
| turn | zatáčka |
| bridge (tile) | most |
| jump | skok |
| arch / door | oblouk / dveře |
| lantern | lucerna |
| fading lantern | hasnoucí lucerna |
| turning bridge | otočný most |
| rock | kámen |
| river / water | řeka / voda |
| mushroom rings | houbové kruhy |
| fog | mlha |
| shadow | stín |
| Escape | Útěk |
| ice | led |
| snowdrift | závěj |
| wind | vítr |
| signal fires / bonfire | signální ohně / oheň |
| reserve | rezerva |
| hint | nápověda |
| undo | vrátit tah |
| Almost! | Skoro! |
| +3 tiles | +3 dlaždice |
| flashlight / lookahead | baterka |
| tile turn | otočení dlaždice |
| The Valley | Údolí |
| Misty Forest | Mlžný les |
| Icy Peaks | Ledové štíty |
| Forest Quarter | Lesní čtvrť |
| Mountain Town | Horské městečko |
| village | vesnice |
| building | stavba |
| restore / upgrade / bloom | obnovit / vylepšit / rozkvět |
| street, street upgrade | ulice, stupeň ulice |
| decoration | ozdoba |
| coziness | útulnost |
| villager quests | úkoly obyvatel |
| daily reward | denní odměna |
| Daily Trail | Stezka dne |
| Night Hike | Noční výprava |
| challenge | výzva |
| chest | truhla |
| wardrobe, item, set, look | šatník, věc, sada, vzhled |
| workshop | dílna |
| No Ads+ | Bez reklam+ |
| starter pack | startovní balíček |
| video (rewarded ad) | video |
| Claim | Získat |
| Wanderer | Poutník |
| Aurora | Polární záře |
| Well | Studna |
| Baker's House | Pekárna |
| Workshop | Dílna |
| Mill | Mlýn |
| Bridge | Most |
| Garden | Zahrada |
| Chapel | Kaple |
| Lantern Square | Lucernové náměstí |
| Lumo's House | Dům Lumo |
| Lighthouse | Maják |
| Herbalist's Cottage | Chaloupka bylinkářky |
| Observatory | Hvězdárna |
| Owl Post | Soví pošta |
| Mushroom Farm | Houbová farma |
| Sawmill | Pila |
| Lantern Workshop | Lucernářská dílna |
| Teahouse | Čajovna |
| Forester's House | Hájovna |
| Swing Bridge | Houpací most |
| Glowing Lake | Zářivé jezero |
| Mine | Důl |
| Forge | Kovárna |
| Cable car | Lanovka |
| Crystal cave | Křišťálová jeskyně |
| Goat farm | Kozí farma |
| Bell tower | Zvonice |
| Hot springs | Horké prameny |
| Stone bridge | Kamenný most |
| Star temple | Hvězdný chrám |
| Summit beacon | Maják na vrcholu |

### sk — Slovenčina

| EN | Slovenčina |
|---|---|
| Lumo | Lumo |
| light (currency) | svetlo |
| coins | mince |
| star | hviezda |
| firefly | svetluška |
| road / path | cesta |
| tile | dlaždica |
| straight, straight ×2 | rovno, rovno ×2 |
| turn | zákruta |
| bridge (tile) | most |
| jump | skok |
| arch / door | oblúk / dvere |
| lantern | lampáš |
| fading lantern | hasnúci lampáš |
| turning bridge | otočný most |
| rock | kameň |
| river / water | rieka / voda |
| mushroom rings | hubové kruhy |
| fog | hmla |
| shadow | tieň |
| Escape | Útek |
| ice | ľad |
| snowdrift | závej |
| wind | vietor |
| signal fires / bonfire | signálne ohne / oheň |
| reserve | rezerva |
| hint | nápoveda |
| undo | vrátiť ťah |
| Almost! | Takmer! |
| +3 tiles | +3 dlaždice |
| flashlight / lookahead | baterka |
| tile turn | otočenie dlaždice |
| The Valley | Údolie |
| Misty Forest | Hmlistý les |
| Icy Peaks | Ľadové štíty |
| Forest Quarter | Lesná štvrť |
| Mountain Town | Horské mestečko |
| village | dedina |
| building | stavba |
| restore / upgrade / bloom | obnoviť / vylepšiť / rozkvet |
| street, street upgrade | ulica, stupeň ulice |
| decoration | ozdoba |
| coziness | útulnosť |
| villager quests | úlohy obyvateľov |
| daily reward | denná odmena |
| Daily Trail | Chodník dňa |
| Night Hike | Nočná túra |
| challenge | výzva |
| chest | truhlica |
| wardrobe, item, set, look | šatník, vec, súprava, výzor |
| workshop | dielňa |
| No Ads+ | Bez reklám+ |
| starter pack | štartovací balík |
| video (rewarded ad) | video |
| Claim | Získať |
| Wanderer | Pútnik |
| Aurora | Polárna žiara |
| Well | Studňa |
| Baker's House | Pekáreň |
| Workshop | Dielňa |
| Mill | Mlyn |
| Bridge | Most |
| Garden | Záhrada |
| Chapel | Kaplnka |
| Lantern Square | Lampášové námestie |
| Lumo's House | Dom Lumo |
| Lighthouse | Maják |
| Herbalist's Cottage | Chalúpka bylinkárky |
| Observatory | Hvezdáreň |
| Owl Post | Sovia pošta |
| Mushroom Farm | Hubová farma |
| Sawmill | Píla |
| Lantern Workshop | Lampášová dielňa |
| Teahouse | Čajovňa |
| Forester's House | Horáreň |
| Swing Bridge | Hojdací most |
| Glowing Lake | Žiarivé jazero |
| Mine | Baňa |
| Forge | Kováčňa |
| Cable car | Lanovka |
| Crystal cave | Krištáľová jaskyňa |
| Goat farm | Kozia farma |
| Bell tower | Zvonica |
| Hot springs | Horúce pramene |
| Stone bridge | Kamenný most |
| Star temple | Hviezdny chrám |
| Summit beacon | Maják na vrchole |

### ro — Română

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | lumină |
| coins | monede |
| star | stea |
| firefly | licurici |
| road / path | drum |
| tile | piesă |
| straight, straight ×2 | înainte, înainte ×2 |
| turn | viraj |
| bridge | pod |
| jump | salt |
| arch / door | arcadă / ușă |
| lantern | felinar |
| fading lantern | felinar care se stinge |
| turning bridge | pod rotativ |
| rock | piatră |
| river / water | râu / apă |
| mushroom rings | inele de ciuperci |
| fog | ceață |
| shadow | umbră |
| Escape | Evadare |
| ice | gheață |
| snowdrift | troian |
| wind | vânt |
| signal fires / bonfires | focuri de semnal / focuri |
| reserve | rezervă |
| hint | indiciu |
| undo | anulează mutarea |
| Almost! | Aproape! |
| +3 tiles | +3 piese |
| flashlight / lookahead | Lanternă |
| tile turn | Rotire piesă |
| cell | căsuță |
| move | mutare |
| The Valley | Valea |
| Misty Forest | Pădurea Cețoasă |
| Icy Peaks | Culmile Înghețate |
| Forest Quarter | Cartierul Pădurii |
| Mountain Town | Orașul de Munte |
| village | sat |
| building; restore / upgrade / bloom | clădire; restaurează / îmbunătățește / înflorire |
| street, street upgrade | stradă, treaptă de stradă |
| decoration | decorațiune |
| coziness | confort |
| villager quests | misiunile sătenilor |
| daily reward | recompensa zilei |
| Daily Trail | Cărarea zilei |
| Night Hike | Drumeția de noapte |
| challenge | provocare |
| chest | cufăr |
| wardrobe, item, set, look | garderobă, obiect, set, ținută |
| workshop | atelier |
| No Ads+ | Fără reclame+ |
| starter pack | pachet de început |
| video | video |
| Claim | Ia |
| Wanderer | Drumeț |
| Aurora | Aurora boreală |
| Well | Fântâna |
| Baker's House | Casa brutarului |
| Workshop | Atelierul |
| Mill | Moara |
| Bridge | Podul |
| Garden | Grădina |
| Chapel | Capela |
| Lantern Square | Piața Felinarelor |
| Lumo's House | Casa lui Lumo |
| Lighthouse | Farul |
| Herbalist's Cottage | Casa ierbăresei |
| Observatory | Observatorul |
| Owl Post | Poșta bufnițelor |
| Mushroom Farm | Ferma de ciuperci |
| Sawmill | Gaterul |
| Lantern Workshop | Atelierul de felinare |
| Teahouse | Ceainăria |
| Forester's House | Casa pădurarului |
| Swing Bridge | Podul-leagăn |
| Glowing Lake | Lacul luminos |
| Mine | Mina |
| Forge | Fierăria |
| Cable car | Telecabina |
| Crystal cave | Peștera de cristal |
| Goat farm | Ferma de capre |
| Bell tower | Clopotnița |
| Hot springs | Izvoarele calde |
| Stone bridge | Podul de piatră |
| Star temple | Templul stelelor |
| Summit beacon | Farul piscului |

### hu — Magyar

| EN | перевод |
|---|---|
| Lumo | Lumo (Lumót, Lumónak) |
| light | fény |
| coins | érme |
| star | csillag |
| firefly | fénybogár |
| road / path | út |
| tile | lapka |
| straight, straight ×2 | egyenes, egyenes ×2 |
| turn | kanyar |
| bridge | híd |
| jump | ugrás |
| arch / door | kapu / ajtó |
| lantern | lámpás |
| fading lantern | kialvó lámpás |
| turning bridge | forgóhíd |
| rock | szikla |
| river / water | folyó / víz |
| mushroom rings | gombakörök |
| fog | köd |
| shadow | árny |
| Escape | Szökés |
| ice | jég |
| snowdrift | hóbucka |
| wind | szél |
| signal fires / bonfires | jelzőtüzek / tüzek |
| reserve | tartalék |
| hint | tipp |
| undo | visszavonás |
| Almost! | Majdnem! |
| +3 tiles | +3 lapka |
| flashlight / lookahead | Zseblámpa |
| tile turn | Lapkaforgatás |
| The Valley | A Völgy |
| Misty Forest | Ködös erdő |
| Icy Peaks | Jeges csúcsok |
| Forest Quarter | Erdei negyed |
| Mountain Town | Hegyi város |
| village | falu |
| building; restore / upgrade / bloom | épület; felújítás / fejlesztés / virágzás |
| street, street upgrade | utca, utcafejlesztés |
| decoration | dísz |
| coziness | meghittség |
| villager quests | lakók feladatai |
| daily reward | napi jutalom |
| Daily Trail | Napi ösvény |
| Night Hike | Éjszakai túra |
| challenge | kihívás |
| chest | láda |
| wardrobe, item, set, look | ruhatár, tárgy, szett, stílus |
| workshop | Műhely |
| No Ads+ | Reklámmentes+ |
| starter pack | Kezdőcsomag |
| video | videó |
| Claim | Begyűjt |
| Wanderer | Vándor |
| Aurora | Sarki fény |
| Well | Kút |
| Baker's House | Pékház |
| Workshop | Műhely |
| Mill | Malom |
| Bridge | Híd |
| Garden | Kert |
| Chapel | Kápolna |
| Lantern Square | Lámpás tér |
| Lumo's House | Lumo háza |
| Lighthouse | Világítótorony |
| Herbalist's Cottage | Füveskunyhó |
| Observatory | Csillagvizsgáló |
| Owl Post | Bagolyposta |
| Mushroom Farm | Gombafarm |
| Sawmill | Fűrésztelep |
| Lantern Workshop | Lámpásműhely |
| Teahouse | Teaház |
| Forester's House | Erdészlak |
| Swing Bridge | Függőhíd |
| Glowing Lake | Fénylő tó |
| Mine | Bánya |
| Forge | Kovácsműhely |
| Cable car | Kötélpálya |
| Crystal cave | Kristálybarlang |
| Goat farm | Kecskefarm |
| Bell tower | Harangtorony |
| Hot springs | Hőforrások |
| Stone bridge | Kőhíd |
| Star temple | Csillagtemplom |
| Summit beacon | Csúcsfény |

### bg — Български

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | светлина |
| coins | монети |
| star | звезда |
| firefly | светулка |
| road / path | път |
| tile | плочка |
| straight, straight ×2 | направо, направо ×2 |
| turn | завой |
| bridge | мост |
| jump | скок |
| arch / door | арка / врата |
| lantern | фенер |
| fading lantern | гаснещ фенер |
| turning bridge | въртящ се мост |
| rock | камък |
| river / water | река / вода |
| mushroom rings | гъбени кръгове |
| fog | мъгла |
| shadow | сянка |
| Escape | Бягство |
| ice | лед |
| snowdrift | пряспа |
| wind | вятър |
| signal fires | сигнални огньове (огън) |
| reserve | резерв |
| hint | подсказка |
| undo | отмени хода |
| Almost! | Почти! |
| +3 tiles | +3 плочки |
| flashlight / lookahead | фенерче |
| tile turn | завъртане |
| The Valley | Долината |
| Misty Forest | Мъгливата гора |
| Icy Peaks | Ледените върхове |
| Forest Quarter | Горски квартал |
| Mountain Town | Планинско градче |
| village | село |
| building; restore / upgrade / bloom | сграда; възстанови / подобри / разцвет |
| street, street upgrade | улица, подобрена улица |
| decoration | украса |
| coziness | уют |
| villager quests | задачи на жителите |
| daily reward | награда на деня |
| Daily Trail | Пътека на деня |
| Night Hike | Нощен поход |
| challenge | изпитание |
| chest | сандък |
| wardrobe, item, set, look | гардероб, вещ, комплект, визия |
| workshop | работилница |
| No Ads+ | Без реклами+ |
| starter pack | стартов пакет |
| video | видео |
| Claim | Вземи |
| Wanderer | Странник |
| Aurora | Северно сияние |
| Well | Кладенец |
| Baker's House | Пекарна |
| Workshop | Работилница |
| Mill | Мелница |
| Bridge | Мост |
| Garden | Градина |
| Chapel | Параклис |
| Lantern Square | Площад на фенерите |
| Lumo's House | Къщата на Lumo |
| Lighthouse | Фар |
| Herbalist's Cottage | Къщичка на билкарката |
| Observatory | Обсерватория |
| Owl Post | Совешка поща |
| Mushroom Farm | Гъбена ферма |
| Sawmill | Дъскорезница |
| Lantern Workshop | Фенерджийница |
| Teahouse | Чайна |
| Forester's House | Къщата на горския |
| Swing Bridge | Висящ мост |
| Glowing Lake | Сияйно езеро |
| Mine | Рудник |
| Forge | Ковачница |
| Cable car | Лифт |
| Crystal cave | Кристална пещера |
| Goat farm | Козя ферма |
| Bell tower | Камбанария |
| Hot springs | Топли извори |
| Stone bridge | Каменен мост |
| Star temple | Звезден храм |
| Summit beacon | Фар на върха |

### hr — Hrvatski

| EN | перевод |
|---|---|
| Lumo | Lumo (ne prevodi se, ne sklanja se) |
| light | svjetlo |
| coins | novčići |
| star | zvjezdica |
| firefly | krijesnica |
| road / path | put |
| tile | pločica |
| straight, straight ×2 | ravno, ravno ×2 |
| turn | skretanje |
| bridge | most |
| jump | skok |
| arch / door | luk / vrata |
| lantern | fenjer |
| fading lantern | gasnući fenjer |
| turning bridge | okretni most |
| rock | kamen |
| river / water | rijeka / voda |
| mushroom rings | krugovi gljiva |
| fog | magla |
| shadow | sjena |
| Escape | Bijeg |
| ice | led |
| snowdrift | snježni nanos (kratko: nanos) |
| wind | vjetar |
| signal fires / bonfires | signalne vatre / vatre |
| reserve | rezerva |
| hint | savjet |
| undo | poništi potez |
| Almost! | Skoro! |
| +3 tiles | +3 pločice |
| flashlight / lookahead | Lampica |
| tile turn | okret pločice |
| The Valley | Dolina |
| Misty Forest | Maglovita šuma |
| Icy Peaks | Ledeni vrhovi |
| Forest Quarter | Šumska četvrt |
| Mountain Town | Planinski grad |
| village | selo |
| building; restore / upgrade / bloom | zgrada; obnovi / nadogradi / procvat |
| street, street upgrade | ulica, korak ulice |
| decoration | ukras |
| coziness | ugođaj |
| villager quests | zadaci mještana |
| daily reward | dnevna nagrada |
| Daily Trail | Staza dana |
| Night Hike | Noćni pohod |
| challenge | izazov |
| chest | škrinja |
| wardrobe, item, set, look | garderoba, stvar, komplet, izgled |
| workshop | radionica |
| No Ads+ | Bez reklama+ |
| starter pack | početni paket |
| video | video |
| Claim | Preuzmi |
| Wanderer | Putnik |
| Aurora | Polarno svjetlo |
| level | razina |
| move | potez |
| cell | polje |
| Well | Bunar |
| Baker's House | Pekarova kuća |
| Workshop | Radionica |
| Mill | Mlin |
| Bridge | Most |
| Garden | Vrt |
| Chapel | Kapelica |
| Lantern Square | Trg fenjera |
| Lumo's House | Kuća Lumo |
| Lighthouse | Svjetionik |
| Herbalist's Cottage | Travarkina kućica |
| Observatory | Zvjezdarnica |
| Owl Post | Sovinja pošta |
| Mushroom Farm | Farma gljiva |
| Sawmill | Pilana |
| Lantern Workshop | Radionica fenjera |
| Teahouse | Čajana |
| Forester's House | Lugarova kuća |
| Swing Bridge | Viseći most |
| Glowing Lake | Svjetleće jezero |
| Mine | Rudnik |
| Forge | Kovačnica |
| Cable car | Žičara |
| Crystal cave | Kristalna špilja |
| Goat farm | Kozja farma |
| Bell tower | Zvonik |
| Hot springs | Toplice |
| Stone bridge | Kameni most |
| Star temple | Zvjezdani hram |
| Summit beacon | Svjetionik vrha |

### sl — Slovenščina

| EN | перевод |
|---|---|
| Lumo | Lumo (ne sklanjamo; »Hiša Lumo«, »Kip Lumo«) |
| light (currency) | svetloba |
| coins | kovanci (1 kovanec, 2 kovanca, 3 kovanci, 5 kovancev) |
| star | zvezdica |
| firefly | kresnica |
| road / path | pot |
| tile | ploščica |
| straight, straight ×2 | naravnost, naravnost ×2 |
| turn | zavoj |
| bridge | most |
| jump | skok |
| arch / door | lok / vrata |
| lantern | svetilka |
| fading lantern | ugašajoča svetilka |
| turning bridge | vrtljivi most |
| rock | skala |
| river / water | reka / voda |
| mushroom rings | gobji krogi |
| fog | megla |
| shadow | senca |
| Escape | Pobeg |
| ice | led |
| snowdrift | zamet |
| wind | veter |
| signal fires / bonfires | signalni ognji / kresovi |
| reserve | rezerva |
| hint | namig |
| undo | razveljavi (potezo) |
| Almost! | Skoraj! |
| +3 tiles | +3 ploščice |
| flashlight / lookahead | Lučka |
| tile turn | Obrat ploščice |
| charge | naboj |
| level (game) | stopnja |
| level (building, coziness) | raven (kratko »rav.«) |
| move | poteza |
| cell | polje |
| The Valley | Dolina |
| Misty Forest | Megleni gozd |
| Icy Peaks | Ledeni vrhovi |
| Forest Quarter | Gozdna četrt |
| Mountain Town | Gorsko mesto |
| village | vas |
| building; restore / upgrade / bloom | stavba; obnovi / nadgradi / razcvet |
| street, street upgrade | ulica, nadgradnja ulice |
| decoration | okras |
| coziness | domačnost |
| villager quests | naloge vaščanov |
| daily reward | dnevna nagrada |
| Daily Trail | Dnevna steza |
| streak / freeze | niz / zamrznitev |
| Night Hike | Nočni pohod |
| hike light | plamenček |
| stage (hike) | etapa |
| challenge | izziv |
| chest | skrinja |
| wardrobe, item, set, look | garderoba, predmet, komplet, videz |
| trail (Lumo's effect) | sled |
| pet | žival / ljubljenček |
| workshop | delavnica |
| No Ads+ | Brez oglasov+ |
| starter pack | Začetni paket |
| video | video |
| Claim | Prevzemi |
| Wanderer | Popotnik |
| Aurora | Severni sij |
| Well | Vodnjak |
| Baker's House | Pekarna |
| Workshop | Delavnica |
| Mill | Mlin |
| Bridge | Most |
| Garden | Vrt |
| Chapel | Kapelica |
| Lantern Square | Trg svetilk |
| Lumo's House | Hiša Lumo |
| Lighthouse | Svetilnik |
| Herbalist's Cottage | Zeliščarkina koča |
| Observatory | Observatorij |
| Owl Post | Sovja pošta |
| Mushroom Farm | Gobja kmetija |
| Sawmill | Žaga |
| Lantern Workshop | Delavnica svetilk |
| Teahouse | Čajnica |
| Forester's House | Gozdarjeva hiša |
| Swing Bridge | Viseči most |
| Glowing Lake | Svetleče jezero |
| Mine | Rudnik |
| Forge | Kovačnica |
| Cable car | Žičnica |
| Crystal cave | Kristalna jama |
| Goat farm | Kozja kmetija |
| Bell tower | Zvonik |
| Hot springs | Topli vrelci |
| Stone bridge | Kamniti most |
| Star temple | Zvezdni tempelj |
| Summit beacon | Svetilnik na vrhu |

Narekovaji: »…«. Nagovor: ti. Množina ICU: one, two, few, other (»enkrat« — `=1`).

### el — Ελληνικά

| EN | перевод |
|---|---|
| Lumo | Lumo (с артиклем: ο Lumo, τον Lumo, του Lumo) |
| Glowtrail | Glowtrail (το Glowtrail) |
| light (currency) | φως |
| coins | νομίσματα |
| star | αστέρι |
| firefly | πυγολαμπίδα |
| road / path | δρόμος |
| tile | πλακίδιο |
| cell (on the board) | τετράγωνο |
| straight, straight ×2 | ευθεία, ευθεία ×2 |
| turn | στροφή |
| bridge | γέφυρα |
| jump | άλμα |
| arch / door | αψίδα / πόρτα |
| lantern | φανάρι |
| fading lantern | φανάρι που σβήνει |
| turning bridge | γυριστή γέφυρα |
| rock | βράχος |
| river / water | ποτάμι / νερό |
| mushroom rings | κύκλοι μανιταριών (κύκλος) |
| fog | ομίχλη |
| shadow | σκιά |
| Escape | Απόδραση |
| ice | πάγος |
| snowdrift | χιονοστιβάδα |
| wind | άνεμος |
| signal fires / bonfires | φωτιές σήματος / φωτιές |
| reserve | ρεζέρβα |
| hint | υπόδειξη |
| undo | αναίρεση κίνησης |
| Almost! | Παραλίγο! |
| +3 tiles | +3 πλακίδια |
| flashlight / lookahead | φακός |
| tile turn (charge) | Περιστροφή (χρήση / χρήσεις) |
| level (game) | πίστα |
| level (building, coziness) | επίπεδο (επ.) |
| move | κίνηση |
| The Valley | Κοιλάδα |
| Misty Forest | Ομιχλώδες Δάσος |
| Icy Peaks | Παγωμένες Κορυφές |
| Forest Quarter | Δασική Συνοικία |
| Mountain Town | Ορεινή Πόλη |
| village | χωριό |
| building; restore / upgrade / bloom | κτίριο; επισκευή / αναβάθμιση / άνθιση |
| street, street upgrade | οδός, βελτίωση οδού |
| decoration | στολίδι (режим — «Στόλισε») |
| coziness | θαλπωρή |
| villager quests | αποστολές κατοίκων |
| weekly quest | αποστολή εβδομάδας |
| daily reward | δώρο ημέρας |
| Daily Trail | Μονοπάτι ημέρας |
| streak | σερί |
| freeze | πάγωμα |
| Night Hike | Νυχτοπορία |
| challenge | δοκιμασία |
| chest | σεντούκι |
| wardrobe, item, set, look | γκαρνταρόμπα, αντικείμενο, σετ, στιλ |
| trail (Lumo's) | ίχνος |
| workshop | εργαστήριο |
| No Ads+ | Χωρίς διαφημίσεις+ |
| starter pack | αρχικό πακέτο |
| video | βίντεο |
| Claim | Πάρε |
| Wanderer / Traveler | Οδοιπόρος |
| Aurora | Βόρειο σέλας |
| Well | Πηγάδι |
| Baker's House | Φούρνος |
| Workshop | Εργαστήριο |
| Mill | Μύλος |
| Bridge | Γέφυρα |
| Garden | Κήπος |
| Chapel | Ξωκλήσι |
| Lantern Square | Πλατεία Φαναριών |
| Lumo's House | Σπίτι του Lumo |
| Lighthouse | Φάρος |
| Herbalist's Cottage | Καλύβα βοτανολόγου |
| Observatory | Αστεροσκοπείο |
| Owl Post | Ταχυδρομείο |
| Mushroom Farm | Φάρμα μανιταριών |
| Sawmill | Πριονιστήριο |
| Lantern Workshop | Φαναράδικο |
| Teahouse | Τεϊοποτείο |
| Forester's House | Σπίτι δασοφύλακα |
| Swing Bridge | Κρεμαστή γέφυρα |
| Glowing Lake | Φωτεινή λίμνη |
| Mine | Ορυχείο |
| Forge | Σιδεράδικο |
| Cable car | Τελεφερίκ |
| Crystal cave | Σπηλιά κρυστάλλων |
| Goat farm | Μαντρί |
| Bell tower | Καμπαναριό |
| Hot springs | Θερμές πηγές |
| Stone bridge | Πέτρινο γεφύρι |
| Star temple | Ναός των άστρων |
| Summit beacon | Φάρος κορυφής |

### sv — Svenska

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | ljus |
| coins | mynt |
| star | stjärna |
| firefly | eldfluga |
| road / path | väg |
| tile | bricka |
| straight, straight ×2 | rakt, rakt ×2 |
| turn | sväng |
| bridge | bro |
| jump | hopp |
| arch / door | båge / dörr |
| lantern | lykta |
| fading lantern | slocknande lykta |
| turning bridge | vridbro |
| rock | sten |
| river / water | flod / vatten |
| mushroom rings | svampringar |
| fog | dimma |
| shadow | skugga |
| Escape | Flykt |
| ice | is |
| snowdrift | snödriva |
| wind | vind |
| signal fires / bonfires | signaleldar / eldar |
| reserve | reserv |
| hint | ledtråd |
| undo | ångra drag |
| Almost! | Nästan! |
| +3 tiles | +3 brickor |
| flashlight / lookahead | ficklampa |
| tile turn | brickvridning |
| The Valley | Dalen |
| Misty Forest | Dimskogen |
| Icy Peaks | Istopparna |
| Forest Quarter | Skogskvarteret |
| Mountain Town | Bergsstaden |
| village | by |
| building; restore / upgrade / bloom | byggnad; bygga upp / uppgradera / blomning |
| street, street upgrade | gata, gatusteg |
| decoration | pynt |
| coziness | mys |
| villager quests | bybornas uppdrag |
| daily reward | dagens belöning |
| Daily Trail | Dagens stig |
| Night Hike | Nattvandring |
| challenge | utmaning |
| chest | kista |
| wardrobe, item, set, look | garderob, sak, set, stil |
| workshop | verkstad |
| No Ads+ | Reklamfritt+ |
| starter pack | startpaket |
| video | video |
| Claim | Hämta |
| Wanderer | Vandrare |
| Aurora | Norrsken |
| Well | Brunn |
| Baker's House | Bageriet |
| Workshop | Verkstad |
| Mill | Kvarn |
| Bridge | Bro |
| Garden | Trädgård |
| Chapel | Kapell |
| Lantern Square | Lykttorget |
| Lumo's House | Lumos hus |
| Lighthouse | Fyr |
| Herbalist's Cottage | Örtstugan |
| Observatory | Observatorium |
| Owl Post | Ugglepost |
| Mushroom Farm | Svampodling |
| Sawmill | Sågverk |
| Lantern Workshop | Lyktverkstad |
| Teahouse | Tehuset |
| Forester's House | Skogvaktarstugan |
| Swing Bridge | Hängbro |
| Glowing Lake | Lysande sjön |
| Mine | Gruva |
| Forge | Smedja |
| Cable car | Linbana |
| Crystal cave | Kristallgrotta |
| Goat farm | Getgård |
| Bell tower | Klocktorn |
| Hot springs | Varma källor |
| Stone bridge | Stenbro |
| Star temple | Stjärntempel |
| Summit beacon | Toppfyren |

### da — Dansk

| EN | da |
|---|---|
| Lumo | Lumo |
| light | lys |
| coins | mønter |
| star | stjerne |
| firefly | ildflue |
| road / path | vej |
| tile | brik |
| straight, straight ×2 | ligeud, ligeud ×2 |
| turn | sving |
| bridge | bro |
| jump | hop |
| arch / door | bue / dør |
| lantern | lygte |
| fading lantern | falmende lygte |
| turning bridge | drejebro |
| rock | sten |
| river / water | flod / vand |
| mushroom rings | svamperinge |
| fog | tåge |
| shadow | skygge |
| Escape | Flugt |
| ice | is |
| snowdrift | snedrive |
| wind | vind |
| signal fires | signalbål / bål |
| reserve | reserve |
| hint | hint |
| undo | fortryd træk |
| Almost! | Næsten! |
| +3 tiles | +3 brikker |
| flashlight / lookahead | lommelygte |
| tile turn | brikdrejning |
| The Valley | Dalen |
| Misty Forest | Tågeskoven |
| Icy Peaks | Istinderne |
| Forest Quarter | Skovkvarteret |
| Mountain Town | Bjergbyen |
| village | landsby |
| building; restore / upgrade / bloom | bygning; genopbyg / opgrader / blomstring |
| street, street upgrade | gade, gadeforbedring |
| decoration | pynt |
| coziness | hygge |
| villager quests | beboeropgaver |
| daily reward | dagens belønning |
| Daily Trail | Dagens sti |
| Night Hike | Nattevandring |
| challenge | udfordring |
| chest | kiste |
| wardrobe, item, set, look | garderobe, ting, sæt, look |
| workshop | værksted |
| No Ads+ | Ingen reklamer+ |
| starter pack | startpakke |
| video | video |
| Claim | Hent |
| Wanderer | Vandrer |
| Aurora | Nordlys |
| level | bane |
| streak | stime |
| freeze | frysning |
| stage (Night Hike) | etape |
| Well | Brønd |
| Baker's House | Bagerhuset |
| Workshop | Værksted |
| Mill | Mølle |
| Bridge | Bro |
| Garden | Have |
| Chapel | Kapel |
| Lantern Square | Lygtepladsen |
| Lumo's House | Lumos hus |
| Lighthouse | Fyrtårn |
| Herbalist's Cottage | Urtehytten |
| Observatory | Observatorium |
| Owl Post | Uglepost |
| Mushroom Farm | Svampefarm |
| Sawmill | Savværk |
| Lantern Workshop | Lygteværksted |
| Teahouse | Tehus |
| Forester's House | Skovfogedens hus |
| Swing Bridge | Hængebro |
| Glowing Lake | Den lysende sø |
| Mine | Mine |
| Forge | Smedje |
| Cable car | Svævebane |
| Crystal cave | Krystalgrotte |
| Goat farm | Gedefarm |
| Bell tower | Klokketårn |
| Hot springs | Varme kilder |
| Stone bridge | Stenbro |
| Star temple | Stjernetempel |
| Summit beacon | Tindefyr |

### nb — Norsk bokmål

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | lys |
| coins | mynter |
| star | stjerne |
| firefly | ildflue |
| road / path | vei |
| tile | brikke |
| straight, straight ×2 | rett fram, rett fram ×2 |
| turn | sving |
| bridge | bro |
| jump | hopp |
| arch / door | bue / dør |
| lantern | lykt |
| fading lantern | slukkende lykt |
| turning bridge | dreiebro |
| rock | stein |
| river / water | elv / vann |
| mushroom rings | sopperinger |
| fog | tåke |
| shadow | skygge |
| Escape | Flukt |
| ice | is |
| snowdrift | snøfonn |
| wind | vind |
| signal fires | signalbål / bål |
| reserve | reserve |
| hint | hint |
| undo | angre trekk |
| Almost! | Nesten! |
| +3 tiles | +3 brikker |
| flashlight / lookahead | Lommelykt |
| tile turn | Brikkevending |
| The Valley | Dalen |
| Misty Forest | Tåkeskogen |
| Icy Peaks | Istindene |
| Forest Quarter | Skogkvartalet |
| Mountain Town | Fjellbyen |
| village | landsby |
| building; restore / upgrade / bloom | bygning; restaurer / oppgrader / blomstring |
| street, street upgrade | gate, gateløft |
| decoration | pynt |
| coziness | hygge |
| villager quests | beboeroppdrag |
| daily reward | dagens belønning |
| Daily Trail | Dagens sti |
| Night Hike | Nattvandring |
| challenge | utfordring |
| chest | kiste |
| wardrobe, item, set, look | garderobe, ting, sett, stil |
| workshop | verksted |
| No Ads+ | Reklamefri+ |
| starter pack | startpakke |
| video | video |
| Claim | Hent |
| Wanderer | Vandrer |
| Aurora | Nordlys |
| Well | Brønn |
| Baker's House | Bakerhus |
| Workshop | Verksted |
| Mill | Mølle |
| Bridge | Bro |
| Garden | Hage |
| Chapel | Kapell |
| Lantern Square | Lyktetorget |
| Lumo's House | Lumos hus |
| Lighthouse | Fyr |
| Herbalist's Cottage | Urtehytte |
| Observatory | Observatorium |
| Owl Post | Uglepost |
| Mushroom Farm | Soppgård |
| Sawmill | Sagbruk |
| Lantern Workshop | Lykteverksted |
| Teahouse | Tehus |
| Forester's House | Skogvokterhus |
| Swing Bridge | Hengebro |
| Glowing Lake | Lysende tjern |
| Mine | Gruve |
| Forge | Smie |
| Cable car | Taubane |
| Crystal cave | Krystallhule |
| Goat farm | Geitegård |
| Bell tower | Klokketårn |
| Hot springs | Varme kilder |
| Stone bridge | Steinbro |
| Star temple | Stjernetempel |
| Summit beacon | Toppvarde |

### fi — Suomi

| EN | перевод |
|---|---|
| Lumo | Lumo (Lumon, Lumoa, Lumolle) |
| light | valo |
| coins | kolikot |
| star | tähti |
| firefly | tulikärpänen |
| road / path | tie / polku |
| tile | laatta |
| straight, straight ×2 | suoraan, suoraan ×2 |
| turn | käännös |
| bridge | silta |
| jump | hyppy |
| arch / door | kaari / ovi |
| lantern | lyhty |
| fading lantern | hiipuva lyhty |
| turning bridge | kääntösilta |
| rock | kivi |
| river / water | joki / vesi |
| mushroom rings | sienirenkaat |
| fog | sumu |
| shadow | varjo |
| Escape | Pako |
| ice | jää |
| snowdrift | kinos |
| wind | tuuli |
| signal fires / bonfire | merkkitulet / nuotio |
| reserve | varasto |
| hint | vihje |
| undo | kumoa siirto |
| Almost! | Melkein! |
| +3 tiles | +3 laattaa |
| flashlight / lookahead | Taskulamppu |
| tile turn | Laatan käännös |
| The Valley | Laakso |
| Misty Forest | Sumumetsä |
| Icy Peaks | Jäiset huiput |
| Forest Quarter | Metsäkortteli |
| Mountain Town | Vuorikaupunki |
| village | kylä |
| building; restore / upgrade / bloom | rakennus; kunnosta / paranna / kukoistus |
| street, street upgrade | katu, kadun parannus |
| decoration | koriste |
| coziness | kodikkuus |
| villager quests | asukkaiden tehtävät |
| daily reward | päivän palkinto |
| Daily Trail | Päivän polku |
| Night Hike | Yöretki |
| challenge | haaste |
| chest | arkku |
| wardrobe, item, set, look | vaatekaappi, esine, setti, asu |
| workshop | paja |
| No Ads+ | Ei mainoksia+ |
| starter pack | aloituspaketti |
| video | video |
| Claim | Lunasta |
| Wanderer | Kulkija |
| Aurora | Revontulet |
| streak | putki |
| freeze | jäädytys |
| Well | Kaivo |
| Baker's House | Leipurin talo |
| Workshop | Paja |
| Mill | Mylly |
| Bridge | Silta |
| Garden | Puutarha |
| Chapel | Kappeli |
| Lantern Square | Lyhtytori |
| Lumo's House | Lumon talo |
| Lighthouse | Majakka |
| Herbalist's Cottage | Yrttimökki |
| Observatory | Tähtitorni |
| Owl Post | Pöllöposti |
| Mushroom Farm | Sienitila |
| Sawmill | Saha |
| Lantern Workshop | Lyhtypaja |
| Teahouse | Teehuone |
| Forester's House | Metsänvartijan talo |
| Swing Bridge | Riippusilta |
| Glowing Lake | Hehkujärvi |
| Mine | Kaivos |
| Forge | Takomo |
| Cable car | Köysirata |
| Crystal cave | Kristalliluola |
| Goat farm | Vuohitila |
| Bell tower | Kellotorni |
| Hot springs | Kuumat lähteet |
| Stone bridge | Kivisilta |
| Star temple | Tähtitemppeli |
| Summit beacon | Huippumajakka |

### lt — Lietuvių

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | šviesa |
| coins | monetos |
| star | žvaigždė |
| firefly | jonvabalis |
| road / path | kelias |
| tile | plytelė |
| straight, straight ×2 | tiesiai, tiesiai ×2 |
| turn | posūkis |
| bridge | tiltas |
| jump | šuolis |
| arch / door | arka / durys |
| lantern | žibintas |
| fading lantern | gęstantis žibintas |
| turning bridge | sukamasis tiltas |
| rock | akmuo |
| river / water | upė / vanduo |
| mushroom rings | grybų žiedai |
| fog | rūkas |
| shadow | šešėlis |
| Escape | Pabėgimas |
| ice | ledas |
| snowdrift | pusnis |
| wind | vėjas |
| signal fires | signaliniai laužai |
| reserve | rezervas |
| hint | užuomina |
| undo | atšaukti ėjimą |
| Almost! | Beveik! |
| +3 tiles | +3 plytelės |
| flashlight / lookahead | žibintuvėlis |
| tile turn | pasukimas |
| The Valley | Slėnis |
| Misty Forest | Ūkanotas miškas |
| Icy Peaks | Ledinės viršūnės |
| Forest Quarter | Miško kvartalas |
| Mountain Town | Kalnų miestelis |
| village | kaimas |
| building; restore / upgrade / bloom | pastatas; atstatyti / patobulinti / žydėjimas (pražysta) |
| street, street upgrade | gatvė, gatvės patobulinimas |
| decoration | puošmena |
| coziness | jaukumas |
| villager quests | gyventojų užduotys |
| daily reward | dienos dovana |
| Daily Trail | Dienos takas |
| Night Hike | Naktinis žygis |
| challenge | išbandymas |
| chest | skrynia |
| wardrobe, item, set, look | drabužinė, daiktas, rinkinys, įvaizdis |
| workshop | dirbtuvės |
| No Ads+ | Be reklamų+ |
| starter pack | pradinis rinkinys |
| video | reklama (mygtukai: „už reklamą“) |
| Claim | Paimti |
| Wanderer | Keliautojas |
| Aurora | Šiaurės pašvaistė (pėdsakas — „Pašvaistė“) |
| streak | serija |
| freeze | užšaldymas |
| Well | Šulinys |
| Baker's House | Kepykla |
| Workshop | Dirbtuvės |
| Mill | Malūnas |
| Bridge | Tiltas |
| Garden | Sodas |
| Chapel | Koplytėlė |
| Lantern Square | Žibintų aikštė |
| Lumo's House | Lumo namai |
| Lighthouse | Švyturys |
| Herbalist's Cottage | Žolininkės trobelė |
| Observatory | Observatorija |
| Owl Post | Pelėdų paštas |
| Mushroom Farm | Grybų ūkis |
| Sawmill | Lentpjūvė |
| Lantern Workshop | Žibintų dirbtuvės |
| Teahouse | Arbatinė |
| Forester's House | Eigulio namai |
| Swing Bridge | Supamasis tiltas |
| Glowing Lake | Švytintis ežeras |
| Mine | Šachta |
| Forge | Kalvė |
| Cable car | Keltuvas |
| Crystal cave | Krištolo urvas |
| Goat farm | Ožkų ūkis |
| Bell tower | Varpinė |
| Hot springs | Karštosios versmės |
| Stone bridge | Akmeninis tiltas |
| Star temple | Žvaigždžių šventykla |
| Summit beacon | Viršūnės švyturys |

### lv — Latviešu

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | gaisma |
| coins | monētas |
| star | zvaigzne |
| firefly | jāņtārpiņš |
| road / path | ceļš |
| tile | flīze |
| straight, straight ×2 | taisni, taisni ×2 |
| turn | pagrieziens |
| bridge | tilts |
| jump | lēciens |
| arch / door | arka / durvis |
| lantern | laterna |
| fading lantern | dziestošā laterna |
| turning bridge | grozāmais tilts |
| rock | akmens |
| river / water | upe / ūdens |
| mushroom rings | sēņu apļi |
| fog | migla |
| shadow | ēna |
| Escape | Bēgšana |
| ice | ledus |
| snowdrift | kupena |
| wind | vējš |
| signal fires / bonfires | signālugunis / ugunskuri |
| reserve | rezerve |
| hint | padoms |
| undo | atsaukt gājienu |
| Almost! | Gandrīz! |
| +3 tiles | +3 flīzes |
| flashlight / lookahead | Lukturītis |
| tile turn | Pagriešana |
| The Valley | Ieleja |
| Misty Forest | Miglainais mežs |
| Icy Peaks | Ledus virsotnes |
| Forest Quarter | Meža kvartāls |
| Mountain Town | Kalnu pilsētiņa |
| village | ciems |
| building; restore / upgrade / bloom | ēka; atjaunot / uzlabot / uzziedēt (uzziedēšana) |
| street, street upgrade | iela, ielas solis |
| decoration | rotājums |
| coziness | mājīgums |
| villager quests | iedzīvotāju uzdevumi |
| daily reward | dienas balva |
| Daily Trail | Dienas taka |
| Night Hike | Nakts pārgājiens |
| challenge | pārbaudījums |
| chest | lāde |
| wardrobe, item, set, look | garderobe, lieta, komplekts, tēls |
| workshop | darbnīca |
| No Ads+ | Bez reklāmām+ |
| starter pack | Sākuma komplekts |
| video | video |
| Claim | Saņemt |
| Wanderer / Traveler | Ceļinieks |
| Aurora | Ziemeļblāzma |
| Light the Path | Izgaismo taku |
| Well | Aka |
| Baker's House | Maiznieka māja |
| Workshop | Darbnīca |
| Mill | Dzirnavas |
| Bridge | Tilts |
| Garden | Dārzs |
| Chapel | Kapela |
| Lantern Square | Laternu laukums |
| Lumo's House | Lumo māja |
| Lighthouse | Bāka |
| Herbalist's Cottage | Zāļu sievas mājiņa |
| Observatory | Observatorija |
| Owl Post | Pūču pasts |
| Mushroom Farm | Sēņu ferma |
| Sawmill | Zāģētava |
| Lantern Workshop | Laternu darbnīca |
| Teahouse | Tējnīca |
| Forester's House | Mežsarga māja |
| Swing Bridge | Šūpuļtilts |
| Glowing Lake | Mirdzošais ezers |
| Mine | Raktuves |
| Forge | Smēde |
| Cable car | Trošu ceļš |
| Crystal cave | Kristālu ala |
| Goat farm | Kazu ferma |
| Bell tower | Zvanu tornis |
| Hot springs | Karstie avoti |
| Stone bridge | Akmens tilts |
| Star temple | Zvaigžņu templis |
| Summit beacon | Virsotnes bāka |

### et — Eesti

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light (currency) | valgus |
| coins | mündid |
| star | täht |
| firefly | jaaniuss |
| road / path | tee (rada) |
| tile | plaat |
| straight, straight ×2 | otse, otse ×2 |
| turn | pööre |
| bridge | sild |
| jump | hüpe |
| arch / door | kaar / uks |
| lantern | latern |
| fading lantern | kustuv latern |
| turning bridge | pöördsild |
| rock | kivi |
| river / water | jõgi / vesi |
| mushroom rings | seeneringid |
| fog | udu |
| shadow | vari |
| Escape | Põgenemine |
| ice | jää |
| snowdrift | hang |
| wind | tuul |
| signal fires / bonfires | signaaltuled / lõkked |
| reserve | varu |
| hint | vihje |
| undo | võta käik tagasi |
| Almost! | Peaaegu! |
| +3 tiles | +3 plaati |
| flashlight / lookahead | taskulamp |
| tile turn | plaadi pööre |
| The Valley | Org |
| Misty Forest | Udune mets |
| Icy Peaks | Jäised tipud |
| Forest Quarter | Metsakvartal |
| Mountain Town | Mägilinn |
| district | linnaosa |
| village | küla |
| building; restore / upgrade / bloom | ehitis; taasta / täiusta / õitseng |
| street, street upgrade | tänav, tänava täiustus |
| decoration | kaunistus |
| coziness | hubasus |
| villager quests | elanike ülesanded |
| daily reward | päevaauhind |
| Daily Trail | Päeva rada |
| Night Hike | Ööretk |
| challenge | katsumus |
| chest | laegas |
| wardrobe, item, set, look | garderoob, ese, komplekt, stiil |
| workshop | töökoda |
| No Ads+ | Reklaamivaba+ |
| starter pack | algpakett |
| video | video |
| Claim | Võta |
| Wanderer | Rändur |
| Aurora | Virmalised |
| hike light | tuluke |
| streak / freeze | seeria / külmutus |
| Well | Kaev |
| Baker's House | Pagarimaja |
| Workshop | Töökoda |
| Mill | Veski |
| Bridge | Sild |
| Garden | Aed |
| Chapel | Kabel |
| Lantern Square | Laternaväljak |
| Lumo's House | Lumo maja |
| Lighthouse | Majakas |
| Herbalist's Cottage | Rohutare |
| Observatory | Tähetorn |
| Owl Post | Öökullipost |
| Mushroom Farm | Seenefarm |
| Sawmill | Saeveski |
| Lantern Workshop | Laternatöökoda |
| Teahouse | Teemaja |
| Forester's House | Metsavahi maja |
| Swing Bridge | Rippsild |
| Glowing Lake | Helendav järv |
| Mine | Kaevandus |
| Forge | Sepikoda |
| Cable car | Köisraudtee |
| Crystal cave | Kristallikoobas |
| Goat farm | Kitsefarm |
| Bell tower | Kellatorn |
| Hot springs | Kuumad allikad |
| Stone bridge | Kivisild |
| Star temple | Tähetempel |
| Summit beacon | Tipumajakas |

### kk — Қазақ тілі

| EN | перевод |
|---|---|
| Lumo | Lumo (жалғау — дефиспен: Lumo-ны, Lumo-ның, Lumo-ға) |
| Glowtrail | Glowtrail |
| light (currency) | жарық |
| coins | тиын |
| star | жұлдыз |
| firefly | жарқырауық |
| road / path | жол |
| tile | тақташа |
| straight, straight ×2 | тура, тура ×2 |
| turn | бұрылыс |
| bridge | көпір |
| jump | секіру |
| arch / door | қақпа / есік |
| lantern | шам |
| fading lantern | сөнетін шам |
| turning bridge | айналмалы көпір |
| rock | тас |
| river / water | өзен / су |
| mushroom rings | саңырауқұлақ шеңберлері (шеңбер) |
| fog | тұман |
| shadow | көлеңке |
| Escape | Қашу |
| ice | мұз |
| snowdrift | күртік |
| wind | жел |
| signal fires / bonfires | белгі оттары / алау |
| reserve | қор |
| hint | кеңес |
| undo | жүрісті қайтару |
| Almost! | Сәл қалды! |
| +3 tiles | +3 тақташа |
| flashlight / lookahead | қалта шам |
| tile turn | тақташаны бұру |
| The Valley | Аңғар |
| Misty Forest | Тұманды орман |
| Icy Peaks | Мұзды шыңдар |
| Forest Quarter | Орман ауданы |
| Mountain Town | Тау қалашығы |
| village | ауыл |
| building; restore / upgrade / bloom | ғимарат; қалпына келтіру / жақсарту / гүлдену |
| street, street upgrade | көше, көше деңгейі |
| decoration | әшекей |
| coziness | жайлылық |
| villager quests | тұрғын тапсырмалары |
| daily reward | күн сыйы |
| Daily Trail | Күн соқпағы |
| Night Hike | Түнгі саяхат |
| challenge | сынақ |
| chest | сандық |
| wardrobe, item, set, look | гардероб, зат, жиынтық, бейне |
| workshop | шеберхана |
| No Ads+ | Жарнамасыз+ |
| starter pack | бастапқы жиынтық |
| video | ролик |
| Claim | Алу |
| Wanderer | Жолаушы |
| Aurora (trail) | Шұғыла |
| Northern Lights (road) | Солтүстік шұғыласы |

**Постройки**

| EN | перевод |
|---|---|
| Well | Құдық |
| Baker's House | Наубайхана |
| Workshop | Шеберхана |
| Mill | Диірмен |
| Bridge | Көпір |
| Garden | Бақ |
| Chapel | Капелла |
| Lantern Square | Шам алаңы |
| Lumo's House | Lumo үйі |
| Lighthouse | Маяк |
| Herbalist's Cottage | Шөпші үйі |
| Observatory | Обсерватория |
| Owl Post | Үкі поштасы |
| Mushroom Farm | Саңырауқұлақ фермасы |
| Sawmill | Ағаш тілгіш |
| Lantern Workshop | Шам шеберханасы |
| Teahouse | Шайхана |
| Forester's House | Орманшы үйі |
| Swing Bridge | Аспалы көпір |
| Glowing Lake | Жарқын көл |
| Mine | Шахта |
| Forge | Ұстахана |
| Cable car | Аспалы жол |
| Crystal cave | Хрусталь үңгір |
| Goat farm | Ешкі фермасы |
| Bell tower | Қоңырау мұнарасы |
| Hot springs | Ыстық бұлақтар |
| Stone bridge | Тас көпір |
| Star temple | Жұлдыз храмы |
| Summit beacon | Шыңдағы маяк |

### uz — Oʻzbekcha

| EN | перевод |
|---|---|
| Lumo | Lumo (Lumoni, Lumoning, Lumoga) |
| light | yorugʻlik |
| coins | tangalar |
| star | yulduz |
| firefly | yaltiroq qoʻngʻiz (qisqa: qoʻngʻiz) |
| road / path | yoʻl |
| tile | plitka |
| straight, straight ×2 | toʻgʻri, toʻgʻri ×2 |
| turn | burilish |
| bridge | koʻprik |
| jump | sakrash |
| arch / door | ravoq / eshik |
| lantern | fonar |
| fading lantern | soʻnuvchi fonar |
| turning bridge | aylanma koʻprik |
| rock | tosh |
| river / water | daryo / suv |
| mushroom rings | qoʻziqorin halqalari |
| fog | tuman |
| shadow | soya |
| Escape | Qochish |
| ice | muz |
| snowdrift | qor uyumi |
| wind | shamol |
| signal fires / bonfires | signal gulxanlari / gulxan |
| reserve | zaxira |
| hint | maslahat |
| undo | yurishni qaytarish (tugma: Yurishni qaytar) |
| Almost! | Oz qoldi! |
| +3 tiles | +3 plitka |
| flashlight / lookahead | Fonarcha |
| tile turn | Plitka burish |
| The Valley | Vodiy |
| Misty Forest | Tumanli oʻrmon |
| Icy Peaks | Muzli choʻqqilar |
| Forest Quarter | Oʻrmon mahallasi |
| Mountain Town | Togʻ shaharchasi |
| village | qishloq |
| building; restore / upgrade / bloom | bino; tiklash / yaxshilash / gullash |
| street, street upgrade | koʻcha, koʻcha bosqichi |
| decoration | bezak |
| coziness | shinamlik |
| villager quests | aholi topshiriqlari |
| daily reward | kunlik sovgʻa |
| Daily Trail | Kun soʻqmogʻi |
| Night Hike | Tungi sayr |
| challenge | sinov |
| chest | sandiq |
| wardrobe, item, set, look | garderob, buyum, toʻplam, obraz |
| workshop | ustaxona |
| No Ads+ | Reklamasiz+ |
| starter pack | Boshlangʻich toʻplam |
| video | video (… evaziga — for a video) |
| Claim | Olish |
| Wanderer | Sayyoh |
| Aurora | Qutb shafaqi |
| level | bosqich |
| streak | seriya |
| Well | Quduq |
| Baker's House | Novvoy uyi |
| Workshop | Ustaxona |
| Mill | Tegirmon |
| Bridge | Koʻprik |
| Garden | Bogʻ |
| Chapel | Ibodatxona |
| Lantern Square | Fonarlar maydoni |
| Lumo's House | Lumo uyi |
| Lighthouse | Mayoq |
| Herbalist's Cottage | Giyohchi uyi |
| Observatory | Rasadxona |
| Owl Post | Boyqush pochtasi |
| Mushroom Farm | Qoʻziqorin fermasi |
| Sawmill | Arraxona |
| Lantern Workshop | Fonar ustaxonasi |
| Teahouse | Choyxona |
| Forester's House | Oʻrmonchi uyi |
| Swing Bridge | Osma koʻprik |
| Glowing Lake | Nurli koʻl |
| Mine | Kon |
| Forge | Temirchixona |
| Cable car | Kanat yoʻli |
| Crystal cave | Billur gʻor |
| Goat farm | Echki fermasi |
| Bell tower | Qoʻngʻiroqxona |
| Hot springs | Issiq buloqlar |
| Stone bridge | Tosh koʻprik |
| Star temple | Yulduz maʼbadi |
| Summit beacon | Choʻqqi mayogʻi |

### az — Azərbaycan dili

| EN | перевод |
|---|---|
| Lumo | Lumo (şəkilçi defislə: Lumo-nu, Lumo-ya, Lumo-nun) |
| light (currency) | işıq |
| coins | sikkə |
| star | ulduz |
| firefly | atəşböcəyi |
| road / path | yol |
| tile | plitə |
| straight, straight ×2 | düz, düz ×2 |
| turn | dönmə |
| bridge | körpü |
| jump | sıçrayış |
| arch / door | tağ / qapı |
| lantern | fənər |
| fading lantern | sönən fənər |
| turning bridge | fırlanan körpü |
| rock | daş |
| river / water | çay / su |
| mushroom rings | göbələk halqaları |
| fog | duman |
| shadow | kölgə |
| Escape | Qaçış |
| ice | buz |
| snowdrift | qar yığını |
| wind | külək |
| signal fires / bonfires | siqnal odları / tonqallar |
| reserve | ehtiyat |
| hint | ipucu |
| undo | gedişi geri al |
| Almost! | Az qaldı! |
| +3 tiles | +3 plitə |
| flashlight / lookahead | cib fənəri |
| tile turn | plitə dönməsi |
| The Valley | Vadi |
| Misty Forest | Dumanlı Meşə |
| Icy Peaks | Buzlu Zirvələr |
| Forest Quarter | Meşə Məhəlləsi |
| Mountain Town | Dağ Şəhəri |
| village | kənd |
| building | tikili |
| restore / upgrade / bloom | bərpa et / yaxşılaşdır / çiçəklənmə |
| street, street upgrade | küçə, küçə təmiri |
| decoration | bəzək |
| coziness | rahatlıq |
| villager quests | sakinlərin tapşırıqları |
| daily reward | günün mükafatı |
| Daily Trail | Günün cığırı |
| Night Hike | Gecə yürüşü |
| challenge | sınaq |
| chest | sandıq |
| wardrobe, item, set, look | qarderob, əşya, dəst, obraz |
| workshop | emalatxana |
| No Ads+ | Reklamsız+ |
| starter pack | Başlanğıc dəsti |
| video | video |
| Claim | Götür |
| Wanderer | Səyyah |
| Aurora | Qütb parıltısı |
| Well | Quyu |
| Baker's House | Çörəkçi evi |
| Workshop | Emalatxana |
| Mill | Dəyirman |
| Bridge | Körpü |
| Garden | Bağ |
| Chapel | İbadətxana |
| Lantern Square | Fənər meydanı |
| Lumo's House | Lumo-nun evi |
| Lighthouse | Mayak |
| Herbalist's Cottage | Otçunun daxması |
| Observatory | Rəsədxana |
| Owl Post | Bayquş poçtu |
| Mushroom Farm | Göbələk ferması |
| Sawmill | Mişarxana |
| Lantern Workshop | Fənər emalatxanası |
| Teahouse | Çayxana |
| Forester's House | Meşəbəyi evi |
| Swing Bridge | Asma körpü |
| Glowing Lake | Parlayan göl |
| Mine | Mədən |
| Forge | Dəmirçixana |
| Cable car | Kanat yolu |
| Crystal cave | Büllur mağara |
| Goat farm | Keçi ferması |
| Bell tower | Zəng qülləsi |
| Hot springs | İsti bulaqlar |
| Stone bridge | Daş körpü |
| Star temple | Ulduz məbədi |
| Summit beacon | Zirvə mayakı |

### ka — ქართული

| EN | перевод |
|---|---|
| Lumo | Lumo (ბრუნვა — დეფისით: Lumo-ს, Lumo-მ) |
| light (currency) | სინათლე |
| coins | მონეტები |
| star | ვარსკვლავი |
| firefly | ციცინათელა |
| road / path | გზა |
| tile | ფილა |
| straight, straight ×2 | პირდაპირ, პირდაპირ ×2 |
| turn | მოხვევა |
| bridge | ხიდი |
| jump | ნახტომი |
| arch / door | თაღი / კარი |
| lantern | ფანარი |
| fading lantern | ქრობადი ფანარი |
| turning bridge | მბრუნავი ხიდი |
| rock | ქვა |
| river / water | მდინარე / წყალი |
| mushroom rings | სოკოს რგოლები |
| fog | ნისლი |
| shadow | ჩრდილი |
| Escape | გაქცევა |
| ice | ყინული |
| snowdrift | ნამქერი |
| wind | ქარი |
| signal fires / bonfire | სასიგნალო კოცონები / კოცონი |
| reserve | რეზერვი |
| hint | მინიშნება |
| undo | სვლის გაუქმება |
| Almost! | კინაღამ! |
| +3 tiles | +3 ფილა |
| flashlight / lookahead | ფანრის სხივი |
| tile turn | ფილის მობრუნება |
| The Valley | ხეობა |
| Misty Forest | ნისლიანი ტყე |
| Icy Peaks | ყინულის მწვერვალები |
| Forest Quarter | ტყის უბანი |
| Mountain Town | მთის ქალაქი |
| village | სოფელი |
| building; restore / upgrade / bloom | შენობა; აღდგენა / გაუმჯობესება / აყვავება |
| street, street upgrade | ქუჩა, ქუჩის საფეხური |
| decoration | მორთულობა |
| coziness | სიმყუდროვე |
| villager quests | მცხოვრებთა დავალებები |
| daily reward | დღის ჯილდო |
| Daily Trail | დღის ბილიკი |
| Night Hike | ღამის ლაშქრობა |
| challenge | გამოცდა |
| chest | სკივრი |
| wardrobe, item, set, look | გარდერობი, ნივთი, ნაკრები, იერი |
| workshop | სახელოსნო |
| No Ads+ | რეკლამის გარეშე+ |
| starter pack | საწყისი ნაკრები |
| video | ვიდეო |
| Claim | აიღე |
| Wanderer | მოგზაური |
| Aurora | ჩრდილოეთის ციალი |
| stage (Night Hike) | ეტაპი |
| streak | სერია |
| freeze | გაყინვა |
| hike light | შუქი |

#### Постройки (`building.*.name`)

| EN | перевод |
|---|---|
| Well | ჭა |
| Baker's House | საცხობი |
| Workshop | სახელოსნო |
| Mill | წისქვილი |
| Bridge | ხიდი |
| Garden | ბაღი |
| Chapel | სამლოცველო |
| Lantern Square | ფანრების მოედანი |
| Lumo's House | Lumo-ს სახლი |
| Lighthouse | შუქურა |
| Herbalist's Cottage | მკურნალის ქოხი |
| Observatory | ობსერვატორია |
| Owl Post | ბუს ფოსტა |
| Mushroom Farm | სოკოს ფერმა |
| Sawmill | სახერხი |
| Lantern Workshop | ფანრების სახელოსნო |
| Teahouse | საჩაიე |
| Forester's House | მეტყევის სახლი |
| Swing Bridge | საქანელა ხიდი |
| Glowing Lake | მანათობელი ტბა |
| Mine | შახტა |
| Forge | სამჭედლო |
| Cable car | საბაგირო |
| Crystal cave | ბროლის მღვიმე |
| Goat farm | თხის ფერმა |
| Bell tower | სამრეკლო |
| Hot springs | ცხელი წყაროები |
| Stone bridge | ქვის ხიდი |
| Star temple | ვარსკვლავთა ტაძარი |
| Summit beacon | მწვერვალის შუქურა |

### hy — Հայերեն

| EN | перевод |
|---|---|
| Lumo | Lumo (Lumo-ի, Lumo-ին, Lumo-ն) |
| light | լույս |
| coins | մետաղադրամներ |
| star | աստղ |
| firefly | լուսատտիկ |
| road / path | ճանապարհ |
| tile | սալիկ |
| straight, straight ×2 | ուղիղ, ուղիղ ×2 |
| turn | շրջադարձ |
| bridge | կամուրջ |
| jump | ցատկ |
| arch / door | կամար / դուռ |
| lantern | լապտեր |
| fading lantern | մարող լապտեր |
| turning bridge | պտտվող կամուրջ |
| rock | քար |
| river / water | գետ / ջուր |
| mushroom rings | սնկային օղակներ |
| fog | մառախուղ |
| shadow | ստվեր |
| Escape | Փախուստ |
| ice | սառույց |
| snowdrift | ձնակույտ |
| wind | քամի |
| signal fires / bonfire | ազդանշանային կրակներ / խարույկ |
| reserve | պահուստ |
| hint | հուշում |
| undo | չեղարկել քայլը |
| Almost! | Գրեթե՛ |
| +3 tiles | +3 սալիկ |
| flashlight / lookahead | Լապտերիկ |
| tile turn | Սալիկի պտույտ |
| The Valley | Հովիտ |
| Misty Forest | Մառախլապատ անտառ |
| Icy Peaks | Սառցե գագաթներ |
| Forest Quarter | Անտառային թաղամաս |
| Mountain Town | Լեռնային քաղաք |
| village | գյուղ |
| building; restore / upgrade / bloom | շինություն; վերականգնել / բարելավել / ծաղկում |
| street, street upgrade | փողոց, փողոցի բարելավում |
| decoration | զարդ |
| coziness | հարմարավետություն |
| villager quests | բնակիչների առաջադրանքներ |
| daily reward | օրվա պարգև |
| Daily Trail | Օրվա արահետ |
| Night Hike | Գիշերային արշավ |
| challenge | փորձություն |
| chest | սնդուկ |
| wardrobe, item, set, look | զգեստապահարան, իր, հավաքածու, կերպար |
| workshop | արհեստանոց |
| No Ads+ | Առանց գովազդի+ |
| starter pack | մեկնարկային փաթեթ |
| video | հոլովակ |
| Claim | Վերցնել |
| Wanderer | Ճամփորդ |
| Aurora | Հյուսիսափայլ |
| streak | շարք |
| stage (Night Hike) | փուլ |
| level | մակարդակ |
| Well | Ջրհոր |
| Baker's House | Հացթուխի տուն |
| Workshop | Արհեստանոց |
| Mill | Հողմաղաց |
| Bridge | Կամուրջ |
| Garden | Այգի |
| Chapel | Մատուռ |
| Lantern Square | Լապտերների հրապարակ |
| Lumo's House | Lumo-ի տունը |
| Lighthouse | Փարոս |
| Herbalist's Cottage | Խոտաբույժի տնակ |
| Observatory | Աստղադիտարան |
| Owl Post | Բվային փոստ |
| Mushroom Farm | Սնկի ֆերմա |
| Sawmill | Սղոցարան |
| Lantern Workshop | Լապտերների արհեստանոց |
| Teahouse | Թեյարան |
| Forester's House | Անտառապահի տուն |
| Swing Bridge | Ճոճվող կամուրջ |
| Glowing Lake | Լուսավոր լիճ |
| Mine | Հանք |
| Forge | Դարբնոց |
| Cable car | Ճոպանուղի |
| Crystal cave | Բյուրեղե քարանձավ |
| Goat farm | Այծաֆերմա |
| Bell tower | Զանգակատուն |
| Hot springs | Տաք աղբյուրներ |
| Stone bridge | Քարե կամուրջ |
| Star temple | Աստղային տաճար |
| Summit beacon | Գագաթի փարոս |

### be — Беларуская

| EN | перевод |
|---|---|
| Lumo | Lumo |
| light | святло |
| coins | манеты |
| star | зорка |
| firefly | светлячок |
| road / path | дарога |
| tile | плітка |
| straight, straight ×2 | прама, прама ×2 |
| turn | паварот |
| bridge | мост |
| jump | скачок |
| arch / door | арка / дзверы |
| lantern | ліхтар |
| fading lantern | згасальны ліхтар |
| turning bridge | паваротны мост |
| rock | камень |
| river / water | рака / вада |
| mushroom rings | грыбныя кольцы |
| fog | туман |
| shadow | цень (м. р.) |
| Escape | Уцёкі |
| ice | лёд |
| snowdrift | гурба |
| wind | вецер |
| signal fires / bonfires | сігнальныя агні / вогнішчы |
| reserve | рэзерв |
| hint | падказка |
| undo | адмяніць ход |
| Almost! | Амаль! |
| +3 tiles | +3 пліткі |
| flashlight / lookahead | ліхтарык |
| tile turn | паварот пліткі |
| The Valley | Даліна |
| Misty Forest | Імглісты лес |
| Icy Peaks | Ледзяныя вяршыні |
| Forest Quarter | Лясны квартал |
| Mountain Town | Горны горад |
| village | вёска |
| building; restore / upgrade / bloom | будынак; аднавіць / палепшыць / росквіт |
| street, street upgrade | вуліца, крок вуліцы |
| decoration | упрыгожанне |
| coziness | утульнасць |
| villager quests | заданні жыхароў |
| daily reward | узнагарода дня |
| Daily Trail | Сцежка дня |
| Night Hike | Начны паход |
| challenge | выпрабаванне |
| chest | куфар |
| wardrobe, item, set, look | гардэроб, рэч, набор, вобраз |
| workshop | майстэрня |
| No Ads+ | Без рэкламы+ |
| starter pack | стартавы набор |
| video | ролік |
| Claim | Забраць |
| Wanderer / Traveler | Падарожнік |
| Aurora | Паўночнае ззянне |
| Well | Калодзеж |
| Baker's House | Дом пекара |
| Workshop | Майстэрня |
| Mill | Млын |
| Bridge | Мост |
| Garden | Сад |
| Chapel | Капліца |
| Lantern Square | Ліхтарная плошча |
| Lumo's House | Дом Lumo |
| Lighthouse | Маяк |
| Herbalist's Cottage | Хатка травніцы |
| Observatory | Абсерваторыя |
| Owl Post | Совіная пошта |
| Mushroom Farm | Грыбная ферма |
| Sawmill | Пільня |
| Lantern Workshop | Ліхтарная майстэрня |
| Teahouse | Гарбатня |
| Forester's House | Дом лесніка |
| Swing Bridge | Мост-арэлі |
| Glowing Lake | Свяцістае возера |
| Mine | Шахта |
| Forge | Кузня |
| Cable car | Канатная дарога |
| Crystal cave | Крыштальная пячора |
| Goat farm | Казіная ферма |
| Bell tower | Званіца |
| Hot springs | Гарачыя крыніцы |
| Stone bridge | Каменны мост |
| Star temple | Зорны храм |
| Summit beacon | Маяк на вяршыні |
