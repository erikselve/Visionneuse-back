// const sharp = require('sharp')
const fs = require('fs');
const mediaBDD = require('../models/media.js');
const sharp = require('sharp');
const {PATH_ALBUM, CHEMIN_TEMP_UPLOAD} = require('../data/config.js')
const {genereNom, sansExtension} = require('./genereNom.js')
const {genereMiniature} = require('./genereMiniature.js')
const { decrementeTagsMedia } = require('../actions/tag.js')

//change un nombre dans un string 'x' en '0000x' sur 5 caractères (il ne faut pas de nombre de plus de 5 caractères)
function formatNomFichier(nombre) {
    const nbChar = nombre.length
    let res = ''
    if (nbChar < 5) {
        for(let index = 0; index < 5 - nbChar; index++)
            res = res+'0'
    }
    res = res + nombre
    return res
}

async function sauvegarde(fichier) {
    let nouveauNom
    try {
        nouveauNom = await genereNom(fichier.file.originalname, PATH_ALBUM)
        fs.mkdirSync(PATH_ALBUM+nouveauNom)
        const couverture = await sharp(CHEMIN_TEMP_UPLOAD+fichier.nom+'/00001/00001.jpg').metadata()
        for (let index = 0; index < fichier.taille.length; index++) {
            const rep = formatNomFichier((index+1).toString())
            fs.mkdirSync(PATH_ALBUM+nouveauNom+'/'+rep)
            const liste = fs.readdirSync(CHEMIN_TEMP_UPLOAD+fichier.nom+'/'+rep)
            for (let index2 = 0; index2 < liste.length; index2++) {
                const element = liste[index2];
                fs.renameSync(CHEMIN_TEMP_UPLOAD+fichier.nom+'/'+rep+'/'+element, PATH_ALBUM+nouveauNom+'/'+rep+'/'+element)
            }
            fs.rmdirSync(CHEMIN_TEMP_UPLOAD+fichier.nom+'/'+rep)
        }
        fs.rmdirSync(CHEMIN_TEMP_UPLOAD+fichier.nom)
        await genereMiniature(PATH_ALBUM+nouveauNom+'/00001/00001.jpg', PATH_ALBUM+'couvertures/'+sansExtension(nouveauNom)+'.webp')
        const albumRecu = new mediaBDD({name: nouveauNom, nomFichier: nouveauNom, taille: {width: couverture.width, height: couverture.height, 
            tomes: fichier.taille}, tags: fichier.tags, type: 'album', nbUtilisation: -1, favori: false, source: fichier.source, 
            favori: (fichier.favori === true), notes: fichier.notes})
        await albumRecu.save()
        console.log('nouvel albul créé: '+nouveauNom);
        return albumRecu   //document créé : son _id permet au front de cibler le nouveau média
    }
    catch(error) {
        console.log(error);
        if (nouveauNom) {
            try {
                //restitution : les pages déjà déplacées retournent au temp d'upload, le répertoire album et l'annexe partent
                const repAlbum = PATH_ALBUM+nouveauNom
                if (fs.existsSync(repAlbum)) {
                    for (const rep of fs.readdirSync(repAlbum)) {
                        const cible = CHEMIN_TEMP_UPLOAD+fichier.nom+'/'+rep
                        fs.mkdirSync(cible, {recursive: true})
                        for (const element of fs.readdirSync(repAlbum+'/'+rep))
                            fs.renameSync(repAlbum+'/'+rep+'/'+element, cible+'/'+element)
                        fs.rmdirSync(repAlbum+'/'+rep)
                    }
                    fs.rmdirSync(repAlbum)
                }
                const couverture = PATH_ALBUM+'couvertures/'+sansExtension(nouveauNom)+'.webp'
                if (fs.existsSync(couverture)) fs.unlinkSync(couverture)
            }
            catch(eRestitution) {
                console.log('RESTITUTION ÉCHOUÉE pour '+fichier.nom+' : '+eRestitution.message+' — ORPHELIN SIGNÉ conservé dans '+PATH_ALBUM)
            }
        }
        return null
    }
}

async function supprime(fichier, id) {
    fs.rmSync(PATH_ALBUM+fichier, {recursive: true, force: true})
    fs.unlinkSync(PATH_ALBUM+'couvertures/'+sansExtension(fichier)+'.webp')
    const media = await mediaBDD.findOneAndDelete({_id: id})   // récupère le document en le supprimant
    if (media !== null) await decrementeTagsMedia(media)       // il emporte ses tags, pas leurs points
}

module.exports = {
    sauvegardeAlbum:  sauvegarde,
    supprimeAlbum: supprime,
    formatNomChiffre: formatNomFichier
}