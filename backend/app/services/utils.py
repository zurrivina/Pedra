from shapely import wkb
import json

def slugify(text):
    """Convertir texto a formato URL-friendly"""
    import re
    text = text.lower().strip()
    text = re.sub(r'[^\w\s-]', '', text)
    text = re.sub(r'[\s_-]+', '-', text)
    text = re.sub(r'^-+|-+$', '', text)
    return text

def wkt_to_geojson(wkt):
    """Convierte WKT POLYGON a GeoJSON geometry"""
    
    if 'POLYGON' in wkt:
        coords_str = wkt.split('((')[1].split('))')[0]
        coords = []
        for point_str in coords_str.split(','):
            point = point_str.strip().split(' ')
            if len(point) == 2:
                coords.append([float(point[0]), float(point[1])])
        return {
        "type": "Polygon",
        "coordinates": [coords]
        }

    elif 'POINT' in wkt:
        coords_str = wkt.split('(')[1].split(')')[0]
        point = coords_str.strip().split(' ')
        if len(point) == 2:
            coords = [float(point[0]), float(point[1])]
        return {
            "type": "Point",
            "coordinates": coords
        }
    
    return None