#![allow(dead_code)] // each test binary uses a different subset of these helpers

//! Builds minimal JPEG files with hand-made EXIF so tests run on real bytes.

pub struct Entry {
    tag: u16,
    kind: u16,
    count: u32,
    data: Vec<u8>,
}

impl Entry {
    pub fn ascii(tag: u16, text: &str) -> Self {
        let mut data = text.as_bytes().to_vec();
        data.push(0);
        Self {
            tag,
            kind: 2,
            count: data.len() as u32,
            data,
        }
    }

    pub fn byte(tag: u16, value: u8) -> Self {
        Self {
            tag,
            kind: 1,
            count: 1,
            data: vec![value],
        }
    }

    pub fn long(tag: u16, value: u32) -> Self {
        Self {
            tag,
            kind: 4,
            count: 1,
            data: value.to_le_bytes().to_vec(),
        }
    }

    pub fn rationals(tag: u16, values: &[(u32, u32)]) -> Self {
        let data = values
            .iter()
            .flat_map(|(n, d)| [n.to_le_bytes(), d.to_le_bytes()].concat())
            .collect();
        Self {
            tag,
            kind: 5,
            count: values.len() as u32,
            data,
        }
    }

    fn extra_len(&self) -> usize {
        if self.data.len() > 4 {
            self.data.len() + self.data.len() % 2
        } else {
            0
        }
    }
}

fn ifd_size(entries: &[Entry]) -> usize {
    2 + 12 * entries.len() + 4 + entries.iter().map(Entry::extra_len).sum::<usize>()
}

fn serialize_ifd(entries: &mut [Entry], offset: usize) -> Vec<u8> {
    entries.sort_by_key(|entry| entry.tag);
    let mut table = (entries.len() as u16).to_le_bytes().to_vec();
    let mut extra = Vec::new();
    let extra_start = offset + 2 + 12 * entries.len() + 4;
    for entry in entries.iter() {
        table.extend(entry.tag.to_le_bytes());
        table.extend(entry.kind.to_le_bytes());
        table.extend(entry.count.to_le_bytes());
        if entry.data.len() <= 4 {
            let mut inline = entry.data.clone();
            inline.resize(4, 0);
            table.extend(inline);
        } else {
            table.extend(((extra_start + extra.len()) as u32).to_le_bytes());
            extra.extend(&entry.data);
            if entry.data.len() % 2 == 1 {
                extra.push(0);
            }
        }
    }
    table.extend(0u32.to_le_bytes());
    table.extend(extra);
    table
}

pub fn build_jpeg(
    mut ifd0: Vec<Entry>,
    mut exif_ifd: Vec<Entry>,
    mut gps_ifd: Vec<Entry>,
) -> Vec<u8> {
    let has_exif = !exif_ifd.is_empty();
    let has_gps = !gps_ifd.is_empty();
    if has_exif {
        ifd0.push(Entry::long(0x8769, 0));
    }
    if has_gps {
        ifd0.push(Entry::long(0x8825, 0));
    }
    let ifd0_size = ifd_size(&ifd0);
    let exif_offset = 8 + ifd0_size;
    let gps_offset = exif_offset + if has_exif { ifd_size(&exif_ifd) } else { 0 };
    for entry in ifd0.iter_mut() {
        if entry.tag == 0x8769 {
            entry.data = (exif_offset as u32).to_le_bytes().to_vec();
        }
        if entry.tag == 0x8825 {
            entry.data = (gps_offset as u32).to_le_bytes().to_vec();
        }
    }
    let mut tiff = b"II*\0".to_vec();
    tiff.extend(8u32.to_le_bytes());
    tiff.extend(serialize_ifd(&mut ifd0, 8));
    if has_exif {
        tiff.extend(serialize_ifd(&mut exif_ifd, exif_offset));
    }
    if has_gps {
        tiff.extend(serialize_ifd(&mut gps_ifd, gps_offset));
    }
    wrap_in_jpeg(&tiff)
}

fn wrap_in_jpeg(tiff: &[u8]) -> Vec<u8> {
    let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE1];
    jpeg.extend(((2 + 6 + tiff.len()) as u16).to_be_bytes());
    jpeg.extend(b"Exif\0\0");
    jpeg.extend(tiff);
    jpeg.extend([0xFF, 0xD9]);
    jpeg
}

pub fn gps_entries(
    lat: [(u32, u32); 3],
    lat_ref: &str,
    lon: [(u32, u32); 3],
    lon_ref: &str,
) -> Vec<Entry> {
    vec![
        Entry::ascii(0x0001, lat_ref),
        Entry::rationals(0x0002, &lat),
        Entry::ascii(0x0003, lon_ref),
        Entry::rationals(0x0004, &lon),
    ]
}
