# Райгородок — Донецкое

Для повторной сборки пакета из гражданских дорог OSM и рельефа SRTM потребуются Python 3.12, numpy и osmium. Из каталога с файлами extract.py, explore.py и build.py выполните команды ниже.

```bash
python -m pip install numpy osmium
curl -fLsS https://download.geofabrik.de/europe/ukraine/ukraine-140101.osm.pbf -o hist.osm.pbf
curl -fLsS https://s3.amazonaws.com/elevation-tiles-prod/skadi/N48/N48E037.hgt.gz -o tile.hgt.gz
python extract.py
python build.py
```

В example.json записаны основная дорога и ветви в массиве roads. Каждая вершина хранит долготу, широту и высоту в метрах. Поле surfaces указывает игровое покрытие каждой линии. Высоты dem.heights лежат в плоском массиве построчно, с запада на восток и с севера на юг. Первая точка имеет координаты dem.west, dem.north. Шаг dem.step измерен в градусах. Параметры w и h задают размеры сетки.

Источники и лицензия перечислены в source.txt.
