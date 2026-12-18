export const SAMPLE_NMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE nmaprun>
<nmaprun scanner="nmap" args="nmap -sS -sV -O -sC --traceroute -oX corp-lan-scan.xml 192.168.10.0/24 10.20.30.15" start="1765987200" startstr="Thu Dec 17 11:00:00 2026" version="7.95" xmloutputversion="1.05">
  <scaninfo type="syn" protocol="tcp" numservices="1000" services="1-1000"/>
  <verbose level="0"/>
  <debugging level="0"/>

  <!-- Core Router / Gateway -->
  <host starttime="1765987201" endtime="1765987214">
    <status state="up" reason="arp-response" reason_ttl="0"/>
    <address addr="192.168.10.1" addrtype="ipv4"/>
    <address addr="74:83:C2:4A:91:0F" addrtype="mac" vendor="Ubiquiti Networks"/>
    <hostnames>
      <hostname name="gw-core-01.corp.local" type="PTR"/>
    </hostnames>
    <ports>
      <port protocol="tcp" portid="22">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="ssh" product="OpenSSH" version="8.9p1" extrainfo="EdgeOS protocol 2.0" ostype="Linux" method="probed" conf="10">
          <cpe>cpe:/a:openbsd:openssh:8.9p1</cpe>
        </service>
        <script id="ssh-hostkey" output="&#xa;  256 9c:42:a1:8b:17:e3:04:d1:2a:f0:5c:b8:31:77:e9:02 (ECDSA)&#xa;  256 f4:19:e0:7c:82:11:3d:6a:90:b3:44:21:c7:8a:55:1e (ED25519)"/>
      </port>
      <port protocol="tcp" portid="53">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="domain" product="dnsmasq" version="2.89" method="probed" conf="10"/>
        <script id="dns-nsid" output="&#xa;  bind.version: dnsmasq-2.89"/>
      </port>
      <port protocol="tcp" portid="80">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="http" product="lighttpd" version="1.4.69" method="probed" conf="10"/>
        <script id="http-title" output="Did not follow redirect to https://192.168.10.1/"/>
      </port>
      <port protocol="tcp" portid="443">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="https" product="lighttpd" version="1.4.69" tunnel="ssl" method="probed" conf="10"/>
        <script id="ssl-cert" output="Subject: commonName=gw-core-01.corp.local/organizationName=Corp NetOps&#xa;Issuer: commonName=Corp Internal Root CA&#xa;Public Key type: rsa&#xa;Public Key bits: 2048&#xa;Not valid before: 2026-01-10T00:00:00&#xa;Not valid after:  2028-01-10T23:59:59"/>
        <script id="http-title" output="EdgeOS — Gateway Administration"/>
      </port>
      <port protocol="udp" portid="161">
        <state state="open|filtered" reason="no-response" reason_ttl="0"/>
        <service name="snmp" product="SNMPv3 server" method="table" conf="3"/>
      </port>
    </ports>
    <os>
      <osmatch name="Ubiquiti EdgeOS 2.0 (Linux 4.14)" accuracy="98">
        <osclass type="router" vendor="Ubiquiti" osfamily="Linux" osgen="4.X" accuracy="98"/>
      </osmatch>
      <osmatch name="Linux 4.15 - 5.6 (Embedded)" accuracy="91">
        <osclass type="general purpose" vendor="Linux" osfamily="Linux" osgen="4.X" accuracy="91"/>
      </osmatch>
    </os>
    <uptime seconds="4821940" lastboot="Tue Oct 22 15:41:00 2026"/>
    <hostscript>
      <script id="clock-skew" output="0s"/>
    </hostscript>
    <times srtt="610" rttvar="190" to="100000"/>
  </host>

  <!-- Linux Web / Application Server -->
  <host starttime="1765987202" endtime="1765987219">
    <status state="up" reason="arp-response" reason_ttl="0"/>
    <address addr="192.168.10.24" addrtype="ipv4"/>
    <address addr="fe80::250:56ff:fe8a:3c19" addrtype="ipv6"/>
    <address addr="00:50:56:8A:3C:19" addrtype="mac" vendor="VMware"/>
    <hostnames>
      <hostname name="web-prod-01.corp.local" type="PTR"/>
      <hostname name="portal.corp.local" type="user"/>
    </hostnames>
    <ports>
      <port protocol="tcp" portid="22">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="ssh" product="OpenSSH" version="9.6p1 Ubuntu 3ubuntu13.5" extrainfo="Ubuntu Linux; protocol 2.0" ostype="Linux" method="probed" conf="10">
          <cpe>cpe:/a:openbsd:openssh:9.6p1</cpe>
        </service>
        <script id="ssh-hostkey" output="&#xa;  256 1a:88:4e:22:c9:71:a0:3e:51:df:6b:08:72:44:91:bc (ECDSA)&#xa;  256 8e:2b:91:04:d7:5a:c3:18:6f:10:e4:79:2a:51:0b:6d (ED25519)"/>
      </port>
      <port protocol="tcp" portid="80">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="http" product="nginx" version="1.26.2" extrainfo="Ubuntu" ostype="Linux" method="probed" conf="10"/>
        <script id="http-server-header" output="nginx/1.26.2 (Ubuntu)"/>
        <script id="http-title" output="301 Moved Permanently"/>
      </port>
      <port protocol="tcp" portid="443">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="https" product="nginx" version="1.26.2" extrainfo="Ubuntu" tunnel="ssl" ostype="Linux" method="probed" conf="10"/>
        <script id="http-title" output="Corp Portal — Internal Dashboard"/>
        <script id="ssl-cert" output="Subject: commonName=portal.corp.local/organizationName=Corp Engineering&#xa;Subject Alternative Name: DNS:portal.corp.local, DNS:web-prod-01.corp.local&#xa;Issuer: commonName=Corp Internal Root CA&#xa;Public Key type: ec&#xa;Public Key bits: 256&#xa;Not valid before: 2026-06-01T00:00:00&#xa;Not valid after:  2027-06-01T23:59:59"/>
        <script id="ssl-enum-ciphers" output="&#xa;  TLSv1.3: &#xa;    ciphers: &#xa;      TLS_AKE_WITH_AES_256_GCM_SHA384 (ecdh_x25519) - A&#xa;      TLS_AKE_WITH_CHACHA20_POLY1305_SHA256 (ecdh_x25519) - A&#xa;  least strength: A"/>
      </port>
      <port protocol="tcp" portid="5432">
        <state state="filtered" reason="admin-prohibited" reason_ttl="64"/>
        <service name="postgresql" method="table" conf="3"/>
      </port>
      <port protocol="tcp" portid="8080">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="http-proxy" product="Node.js Express framework" version="4.21" method="probed" conf="10"/>
        <script id="http-methods" output="&#xa;  Supported Methods: GET HEAD POST OPTIONS"/>
      </port>
    </ports>
    <os>
      <osmatch name="Linux 6.5 - 6.8 (Ubuntu 24.04 LTS)" accuracy="97">
        <osclass type="general purpose" vendor="Linux" osfamily="Linux" osgen="6.X" accuracy="97"/>
      </osmatch>
      <osmatch name="Linux 5.15 - 6.2" accuracy="92">
        <osclass type="general purpose" vendor="Linux" osfamily="Linux" osgen="5.X" accuracy="92"/>
      </osmatch>
    </os>
    <uptime seconds="1294520" lastboot="Wed Dec 02 11:24:40 2026"/>
    <hostscript>
      <script id="clock-skew" output="mean: -1s, deviation: 0s, median: -1s"/>
    </hostscript>
    <times srtt="1240" rttvar="340" to="100000"/>
  </host>

  <!-- Windows Active Directory Domain Controller -->
  <host starttime="1765987203" endtime="1765987225">
    <status state="up" reason="arp-response" reason_ttl="0"/>
    <address addr="192.168.10.10" addrtype="ipv4"/>
    <address addr="00:50:56:8A:71:D4" addrtype="mac" vendor="VMware"/>
    <hostnames>
      <hostname name="dc01.corp.local" type="PTR"/>
    </hostnames>
    <ports>
      <port protocol="tcp" portid="53">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="domain" product="Simple DNS Plus" ostype="Windows" method="probed" conf="10"/>
      </port>
      <port protocol="tcp" portid="88">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="kerberos-sec" product="Microsoft Windows Kerberos" extrainfo="server time: 2026-12-17 16:00:05Z" ostype="Windows" method="probed" conf="10"/>
      </port>
      <port protocol="tcp" portid="135">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="msrpc" product="Microsoft Windows RPC" ostype="Windows" method="probed" conf="10"/>
      </port>
      <port protocol="tcp" portid="389">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="ldap" product="Microsoft Windows Active Directory LDAP" extrainfo="Domain: corp.local0., Site: Default-First-Site-Name" ostype="Windows" method="probed" conf="10"/>
        <script id="ldap-rootdse" output="&#xa;  defaultNamingContext: DC=corp,DC=local&#xa;  dnsHostName: dc01.corp.local&#xa;  domainFunctionality: 7 (Windows Server 2016/2022)&#xa;  forestFunctionality: 7"/>
      </port>
      <port protocol="tcp" portid="445">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="microsoft-ds" product="Windows Server 2022 Standard" ostype="Windows" method="probed" conf="10"/>
      </port>
      <port protocol="tcp" portid="636">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="ldaps" product="Microsoft Windows Active Directory LDAP" tunnel="ssl" ostype="Windows" method="probed" conf="10"/>
        <script id="ssl-cert" output="Subject: commonName=dc01.corp.local&#xa;Issuer: commonName=Corp Enterprise Issuing CA&#xa;Public Key type: rsa&#xa;Public Key bits: 2048&#xa;Not valid before: 2026-03-15T00:00:00&#xa;Not valid after:  2028-03-15T23:59:59"/>
      </port>
      <port protocol="tcp" portid="3268">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="globalcatLDAP" product="Microsoft Windows Active Directory LDAP" ostype="Windows" method="probed" conf="10"/>
      </port>
      <port protocol="tcp" portid="3389">
        <state state="open" reason="syn-ack" reason_ttl="128"/>
        <service name="ms-wbt-server" product="Microsoft Terminal Services" ostype="Windows" method="probed" conf="10"/>
        <script id="rdp-ntlm-info" output="&#xa;  Target_Name: CORP&#xa;  NetBIOS_Domain_Name: CORP&#xa;  NetBIOS_Computer_Name: DC01&#xa;  DNS_Domain_Name: corp.local&#xa;  DNS_Computer_Name: dc01.corp.local&#xa;  Product_Version: 10.0.20348&#xa;  System_Time: 2026-12-17T16:00:06+00:00"/>
      </port>
    </ports>
    <os>
      <osmatch name="Microsoft Windows Server 2022 (Build 20348)" accuracy="99">
        <osclass type="general purpose" vendor="Microsoft" osfamily="Windows" osgen="2022" accuracy="99"/>
      </osmatch>
      <osmatch name="Microsoft Windows Server 2019" accuracy="93">
        <osclass type="general purpose" vendor="Microsoft" osfamily="Windows" osgen="2019" accuracy="93"/>
      </osmatch>
    </os>
    <uptime seconds="2410800" lastboot="Thu Nov 19 13:20:00 2026"/>
    <hostscript>
      <script id="smb2-security-mode" output="&#xa;  3:1:1: &#xa;    Message signing enabled and required"/>
      <script id="smb2-time" output="&#xa;  date: 2026-12-17T16:00:07&#xa;  start_date: 2026-11-19T18:20:00"/>
      <script id="smb-os-discovery" output="&#xa;  OS: Windows Server 2022 Standard 20348 (Windows Server 2022 Standard 6.3)&#xa;  Computer name: DC01&#xa;  Domain name: corp.local&#xa;  FQDN: dc01.corp.local"/>
    </hostscript>
    <times srtt="980" rttvar="210" to="100000"/>
  </host>

  <!-- IoT Security Camera -->
  <host starttime="1765987204" endtime="1765987216">
    <status state="up" reason="arp-response" reason_ttl="0"/>
    <address addr="192.168.10.58" addrtype="ipv4"/>
    <address addr="B4:A3:82:19:F0:2C" addrtype="mac" vendor="Hangzhou Hikvision Digital Technology"/>
    <hostnames>
      <hostname name="cam-lobby-02.iot.local" type="PTR"/>
    </hostnames>
    <ports>
      <port protocol="tcp" portid="80">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="http" product="Hikvision IP Camera httpd" version="V5.7.15" method="probed" conf="10"/>
        <script id="http-title" output="Hikvision Network Camera Web Console"/>
        <script id="http-robots.txt" output="1 disallowed entry&#xa;/doc/page/login.asp"/>
      </port>
      <port protocol="tcp" portid="554">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="rtsp" product="Hikvision IPCam rtspd" method="probed" conf="10"/>
        <script id="rtsp-methods" output="OPTIONS, DESCRIBE, PLAY, PAUSE, SETUP, TEARDOWN, SET_PARAMETER, GET_PARAMETER"/>
      </port>
      <port protocol="tcp" portid="8000">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="http-alt" product="Hikvision SDK Control" method="probed" conf="8"/>
      </port>
      <port protocol="tcp" portid="8443">
        <state state="open" reason="syn-ack" reason_ttl="64"/>
        <service name="https-alt" product="Hikvision IP Camera httpd" tunnel="ssl" method="probed" conf="10"/>
        <script id="ssl-cert" output="Subject: commonName=DS-2CD2143G2-I&#xa;Issuer: commonName=DS-2CD2143G2-I (Self-Signed)&#xa;Public Key type: rsa&#xa;Public Key bits: 2048"/>
      </port>
    </ports>
    <os>
      <osmatch name="Hikvision DS-2CD Embedded Linux 4.9" accuracy="95">
        <osclass type="webcam" vendor="Hikvision" osfamily="Linux" osgen="4.X" accuracy="95"/>
      </osmatch>
      <osmatch name="Linux 4.4 - 4.14 (ARM Embedded)" accuracy="88">
        <osclass type="specialized" vendor="Linux" osfamily="Linux" osgen="4.X" accuracy="88"/>
      </osmatch>
    </os>
    <times srtt="3420" rttvar="890" to="100000"/>
  </host>

  <!-- Routed DMZ Database Host (Demonstrates Traceroute Hops via Core Gateway) -->
  <host starttime="1765987206" endtime="1765987222">
    <status state="up" reason="syn-ack" reason_ttl="63"/>
    <address addr="10.20.30.15" addrtype="ipv4"/>
    <hostnames>
      <hostname name="db-analytics-01.dmz.local" type="PTR"/>
    </hostnames>
    <ports>
      <port protocol="tcp" portid="22">
        <state state="open" reason="syn-ack" reason_ttl="63"/>
        <service name="ssh" product="OpenSSH" version="9.2p1 Debian 2+deb12u3" ostype="Linux" method="probed" conf="10"/>
        <script id="ssh-hostkey" output="&#xa;  256 d3:09:4a:7b:11:f2:8c:40:a5:1b:6e:93:02:cc:74:e1 (ED25519)"/>
      </port>
      <port protocol="tcp" portid="5432">
        <state state="open" reason="syn-ack" reason_ttl="63"/>
        <service name="postgresql" product="PostgreSQL DB" version="16.4" method="probed" conf="10"/>
        <script id="ssl-cert" output="Subject: commonName=db-analytics-01.dmz.local&#xa;Issuer: commonName=Corp Internal Root CA&#xa;Public Key type: rsa&#xa;Public Key bits: 4096"/>
      </port>
      <port protocol="tcp" portid="9100">
        <state state="open" reason="syn-ack" reason_ttl="63"/>
        <service name="jetdirect" product="Prometheus Node Exporter" version="1.8.2" method="probed" conf="9"/>
      </port>
    </ports>
    <os>
      <osmatch name="Debian GNU/Linux 12 (Linux 6.1)" accuracy="96">
        <osclass type="general purpose" vendor="Linux" osfamily="Linux" osgen="6.X" accuracy="96"/>
      </osmatch>
    </os>
    <trace port="22" proto="tcp">
      <hop ttl="1" ipaddr="192.168.10.1" rtt="0.64" host="gw-core-01.corp.local"/>
      <hop ttl="2" ipaddr="10.20.30.15" rtt="2.18" host="db-analytics-01.dmz.local"/>
    </trace>
    <times srtt="2180" rttvar="410" to="100000"/>
  </host>

  <!-- Example down host (should be filtered out from map canvas) -->
  <host>
    <status state="down" reason="no-response" reason_ttl="0"/>
    <address addr="192.168.10.99" addrtype="ipv4"/>
  </host>

  <runstats>
    <finished time="1765987228" timestr="Thu Dec 17 11:00:28 2026" summary="Nmap done at Thu Dec 17 11:00:28 2026; 6 IP addresses (5 hosts up) scanned in 28.14 seconds" elapsed="28.14" exit="success"/>
    <hosts up="5" down="1" total="6"/>
  </runstats>
</nmaprun>
`;
