-- JBSM Fleet Management - production reference seed
-- Jalankan HANYA setelah schema.sql pada database produksi BARU.
-- Tidak membuat akun demo dan tidak menghapus data. Aman dijalankan ulang.

INSERT INTO damage_categories (name, keywords, is_active) VALUES
('Mesin','mesin,engine,oli mesin,overheat,panas mesin,asap mesin',1),
('Rem','rem,ngerem,pengereman,kampas rem,minyak rem,master rem',1),
('Ban','ban,bocor,kempes,roda,tapak ban,velg,getar',1),
('Kelistrikan','aki,accu,baterai,kelistrikan,starter,alternator,sekering',1),
('Lampu','lampu,lampu sein,sein,headlamp,stoplamp,indikator',1),
('Transmisi','transmisi,gigi,gear,clutch,kopling,persneling',1),
('Hidrolik','hidrolik,pompa hidrolik,seal hidrolik',1),
('Bodi','bodi,pintu,kaca,spion,cat,body',1),
('AC','ac,air conditioner,blower,pendingin kabin',1),
('Lainnya','',1)
ON CONFLICT (name) DO NOTHING;
